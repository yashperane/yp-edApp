import { GoogleGenAI, Type } from "@google/genai";

// Phase-3 grading helper. aiService.js is intentionally left untouched:
// this mirrors its fast single-hop pattern (one Gemini key -> lite model ->
// flash model -> single NVIDIA backup) so exam grading stays quick.

const PRIMARY_MODEL = "gemini-3.5-flash-lite";
const SECONDARY_MODEL = "gemini-3.8-flash";
const NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const GEMINI_TIMEOUT_MS = 15_000;
const NVIDIA_TIMEOUT_MS = 15_000;
let geminiKeyIndex = 0;

const gradeSchema = {
  type: Type.OBJECT,
  required: ["score", "feedback"],
  properties: {
    score: { type: Type.NUMBER },
    feedback: { type: Type.STRING },
  },
};

const gradeBatchSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    required: ["questionNumber", "score", "feedback"],
    properties: {
      questionNumber: { type: Type.INTEGER },
      score: { type: Type.NUMBER },
      feedback: { type: Type.STRING },
    },
  },
};

function getGeminiKeys() {
  return [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
  ].filter(Boolean);
}

function getGeminiApiKey() {
  const keys = getGeminiKeys();
  if (!keys.length) throw new Error("GEMINI_API_KEY is missing.");
  const apiKey = keys[geminiKeyIndex % keys.length];
  geminiKeyIndex += 1;
  return apiKey;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("AI provider timed out.");
      error.code = "AI_TIMEOUT";
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function parseJsonText(text) {
  let cleaned = String(text || "").trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (cleaned.startsWith("[") && cleaned.endsWith("]")) return JSON.parse(cleaned);
  if (cleaned.startsWith("{") && cleaned.endsWith("}")) return JSON.parse(cleaned);
  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    try { return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)); } catch { /* fall through to object form */ }
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  throw new Error("AI provider returned malformed JSON.");
}

async function callGemini({ model, prompt, apiKey, schema = gradeSchema, timeoutMs = GEMINI_TIMEOUT_MS }) {
  const ai = new GoogleGenAI({ apiKey });
  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: prompt,
      config: { responseMimeType: "application/json", responseSchema: schema },
      httpOptions: { timeout: timeoutMs },
    }),
    timeoutMs
  );
  const text = response?.text;
  if (!text) throw new Error("Gemini returned an empty response.");
  return parseJsonText(text);
}

async function callNvidia({ prompt, maxTokens = 400, timeoutMs = NVIDIA_TIMEOUT_MS }) {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) throw new Error("NVIDIA_API_KEY is missing.");
  const response = await withTimeout(
    fetch(process.env.NVIDIA_NIM_URL || NVIDIA_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model: NVIDIA_MODEL,
        messages: [
          { role: "system", content: "Return JSON only. Do not wrap the JSON in markdown." },
          { role: "user", content: prompt },
        ],
        max_tokens: maxTokens,
      }),
    }),
    timeoutMs
  );
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`NVIDIA NIM returned ${response.status}: ${body.slice(0, 200)}`);
  }
  const payload = await response.json();
  const text = payload?.choices?.[0]?.message?.content;
  if (!text) throw new Error("NVIDIA NIM returned an empty response.");
  return parseJsonText(text);
}

async function generateGradeJson(prompt, { schema = gradeSchema, maxTokens = 400, timeoutMs = undefined } = {}) {
  const apiKey = getGeminiApiKey();
  try {
    return await callGemini({ model: PRIMARY_MODEL, prompt, apiKey, schema, timeoutMs });
  } catch (primaryError) {
    try {
      return await callGemini({ model: SECONDARY_MODEL, prompt, apiKey, schema, timeoutMs });
    } catch (secondaryError) {
      try {
        return await callNvidia({ prompt, maxTokens, timeoutMs });
      } catch (nvidiaError) {
        const error = new Error(
          `AI grading unavailable. Gemini: ${primaryError.message}; Secondary: ${secondaryError.message}; NVIDIA: ${nvidiaError.message}`
        );
        error.status = 503;
        throw error;
      }
    }
  }
}

function clampScore(value, maxMarks) {
  const score = Number(value);
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(maxMarks, Math.round(score * 10) / 10));
}

function cleanFeedback(value, maxLength = 180) {
  const feedback = String(value || "").trim().replace(/\s+/g, " ");
  if (!feedback) return "Graded automatically.";
  return feedback.length > maxLength ? `${feedback.slice(0, maxLength - 3).trim()}...` : feedback;
}


/**
 * Grade one student's code answer against one exam question.
 * Returns { score (0..maxMarks), feedback (one line) }.
 */
export async function gradeExamAnswer({ subject, prompt, code, maxMarks }) {
  const safeMaxMarks = Math.max(1, Number(maxMarks) || 10);
  const submittedCode = String(code || "").trim();

  if (!submittedCode) {
    return { score: 0, feedback: "No code was submitted for this question." };
  }

  const gradingPrompt = [
    "You are a strict but fair programming examiner for first-year Indian college students.",
    "",
    `Subject: ${subject}`,
    `Question (maxMarks = ${safeMaxMarks}): ${prompt}`,
    "",
    "Student's submitted code:",
    "```",
    submittedCode.slice(0, 6000),
    "```",
    "",
    "Grade ONLY this code against this exact question:",
    `- Award marks for correctness of logic, syntax, and completeness relative to maxMarks (${safeMaxMarks}). Give partial credit where the approach is right but execution details fail.`,
    `- Never award more than ${safeMaxMarks}.`,
    "- feedback: ONE short line (max 180 characters) naming the main strength or the exact mistake. No code in feedback.",
    `- Return JSON only: {"score": <number between 0 and ${safeMaxMarks}>, "feedback": "<one line>"}`,
  ].join("\n");

  const payload = await generateGradeJson(gradingPrompt);
  return {
    score: clampScore(payload?.score, safeMaxMarks),
    feedback: cleanFeedback(payload?.feedback),
  };
}

/**
 * Batch-grade one student's whole exam in ONE AI call.
 * @param {{ subject: string, answers: Array<{questionNumber:number, prompt:string, maxMarks:number, studentCode:string}> }} input
 * @returns Promise<Array<{questionNumber:number, score:number, feedback:string}>>
 *   One entry per input answer, in input order. Empty answers score 0 without
 *   an API call; if every answer is empty the AI is never called at all.
 */
export async function gradeFullExamBatch({ subject, answers }) {
  const items = (Array.isArray(answers) ? answers : []).map((item) => ({
    questionNumber: Number(item?.questionNumber) || 0,
    prompt: String(item?.prompt || ""),
    maxMarks: Math.max(1, Number(item?.maxMarks) || 10),
    studentCode: String(item?.studentCode || item?.code || "").trim(),
  }));

  const nonEmpty = items.filter((item) => item.studentCode);
  if (!nonEmpty.length) {
    return items.map((item) => ({
      questionNumber: item.questionNumber,
      score: 0,
      feedback: "No code was submitted for this question.",
    }));
  }

  const sections = nonEmpty.map((item, index) => [
    `--- Answer ${index + 1} (questionNumber = ${item.questionNumber}, maxMarks = ${item.maxMarks}) ---`,
    `Question: ${item.prompt}`,
    "Student code:",
    "```",
    item.studentCode.slice(0, 6000),
    "```",
  ].join("\n"));

  const batchPrompt = [
    "You are a strict but fair programming examiner for first-year Indian college students.",
    "",
    `Subject: ${subject}`,
    "",
    `Grade ALL ${nonEmpty.length} answers below in ONE response. Each answer is independent — judge it only against its own question.`,
    "",
    sections.join("\n\n"),
    "",
    "Rules:",
    "- For each answer, award marks for correctness of logic, syntax, and completeness relative to that answer's maxMarks. Give partial credit where the approach is right but execution details fail.",
    "- Never award more than that answer's maxMarks (clamp score to 0..maxMarks).",
    "- feedback: ONE short line (max 150 characters) naming the main strength or the exact mistake. No code in feedback.",
    '- Return a JSON array with exactly one object per answer, in the same order: [{"questionNumber": <number>, "score": <number>, "feedback": "<one line>"}]',
    "- Copy each questionNumber exactly; do not add, drop, or renumber answers.",
  ].join("\n");

  const payload = await generateGradeJson(batchPrompt, {
    schema: gradeBatchSchema,
    maxTokens: 200 + nonEmpty.length * 300,
    timeoutMs: 30_000,
  });

  const rows = Array.isArray(payload) ? payload : payload?.answers;
  const byNumber = new Map();
  if (Array.isArray(rows)) {
    rows.forEach((row, index) => {
      const key = Number(row?.questionNumber) || nonEmpty[index]?.questionNumber;
      if (key && !byNumber.has(key)) byNumber.set(key, row);
    });
  }

  return items.map((item) => {
    if (!item.studentCode) {
      return { questionNumber: item.questionNumber, score: 0, feedback: "No code was submitted for this question." };
    }
    const row = byNumber.get(item.questionNumber);
    return {
      questionNumber: item.questionNumber,
      score: clampScore(row?.score, item.maxMarks),
      feedback: cleanFeedback(row?.feedback, 150),
    };
  });
}
