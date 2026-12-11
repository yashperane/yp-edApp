import { GoogleGenAI, Type } from "@google/genai";
import { HintCache } from "../models/HintCache.js";
import { normalizeTitle } from "../utils/normalize.js";

const memoryHintCache = new Map();
const PROVIDER_TIMEOUT_MS = 25_000;
const PRIMARY_MODEL = "gemini-3.5-flash-lite";
const SECONDARY_MODEL = "gemini-3.8-flash";
const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
let geminiKeyIndex = 0;

const hintSchema = {
  type: Type.OBJECT,
  required: ["logicSteps", "conceptsNeeded", "edgeCases"],
  properties: {
    logicSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["english", "marathi"],
        properties: {
          english: { type: Type.STRING },
          marathi: { type: Type.STRING },
        },
      },
    },
    conceptsNeeded: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    edgeCases: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
};

const vivaSchema = {
  type: Type.OBJECT,
  required: ["questions"],
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["question", "options", "correctIndex"],
        properties: {
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
        },
      },
    },
  },
};

function getGeminiApiKey() {
  const GEMINI_KEYS = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
  ].filter(Boolean);
  if (!GEMINI_KEYS.length) {
    throw new Error("GEMINI_API_KEY is missing.");
  }
  const apiKey = GEMINI_KEYS[geminiKeyIndex % GEMINI_KEYS.length];
  geminiKeyIndex += 1;
  return apiKey;
}

function getGeminiClient(apiKey) {
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }
  return new GoogleGenAI({ apiKey });
}

function withTimeout(promise, ms = PROVIDER_TIMEOUT_MS) {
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

function isSecondaryGeminiError(error) {
  const status = Number(error?.status || error?.code || error?.statusCode);
  const message = String(error?.message || error || "").toLowerCase();
  return (
    status === 503 ||
    status === 429 ||
    error?.code === "AI_TIMEOUT" ||
    message.includes("timed out") ||
    message.includes("503") ||
    message.includes("429") ||
    message.includes("resource exhausted") ||
    message.includes("too many requests")
  );
}

function parseJsonText(text) {
  let cleaned = String(text || "").trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
    return JSON.parse(cleaned);
  }

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  }
  throw new Error("AI provider returned malformed JSON.");
}

async function callGemini({ model, prompt, schema, temperature, apiKey }) {
  const ai = getGeminiClient(apiKey);
  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature,
      },
      httpOptions: { timeout: PROVIDER_TIMEOUT_MS },
    })
  );
  const text = response?.text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return parseJsonText(text);
}

async function callNvidia({ mode, prompt }) {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    throw new Error("NVIDIA_API_KEY is missing.");
  }

  const model =
    mode === "hint"
      ? "mistralai/mistral-large-4-1t-a52b"
      : "mistralai/mistral-large-4-1t-a52b";

  const response = await withTimeout(
    fetch(process.env.NVIDIA_NIM_URL || NVIDIA_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: "Return JSON only. Do not wrap the JSON in markdown.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 2_500,
      }),
    })
  );

  if (!response.ok) {
    const body = await response.text();
    const error = new Error(`NVIDIA NIM returned ${response.status}: ${body.slice(0, 300)}`);
    error.status = response.status;
    throw error;
  }

  const payload = await response.json();
  const text = payload?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error("NVIDIA NIM returned an empty response.");
  }
  return parseJsonText(text);
}

async function generateJson({ mode, prompt, schema, temperature }) {
  const apiKey = getGeminiApiKey();
  let primaryError;
  try {
    return await callGemini({
      model: process.env.GEMINI_PRIMARY_MODEL || PRIMARY_MODEL,
      prompt,
      schema,
      temperature,
      apiKey,
    });
  } catch (error) {
    primaryError = error;
    if (!isSecondaryGeminiError(error)) {
      return callNvidia({ mode, prompt });
    }
  }

  try {
    return await callGemini({
      model: process.env.GEMINI_SECONDARY_MODEL || SECONDARY_MODEL,
      prompt,
      schema,
      temperature,
      apiKey,
    });
  } catch (secondaryError) {
    try {
      return await callNvidia({ mode, prompt });
    } catch (nvidiaError) {
      const error = new Error(
        `AI providers unavailable. Primary: ${primaryError.message}; Secondary: ${secondaryError.message}; NVIDIA: ${nvidiaError.message}`
      );
      error.status = 503;
      throw error;
    }
  }
}

function cleanHintPayload(payload) {
  return {
    logicSteps: Array.isArray(payload?.logicSteps)
      ? payload.logicSteps.slice(0, 8).map((step) => ({
          english: String(step?.english || "").trim(),
          marathi: String(step?.marathi || "").trim(),
        }))
      : [],
    conceptsNeeded: Array.isArray(payload?.conceptsNeeded)
      ? payload.conceptsNeeded.slice(0, 8).map(String)
      : [],
    edgeCases: Array.isArray(payload?.edgeCases)
      ? payload.edgeCases.slice(0, 8).map(String)
      : [],
  };
}

export async function getSocraticHints({ subject, problemTitle, problemStatement }) {
  const normalizedSubject = String(subject || "").trim();
  const normalizedTitle = normalizeTitle(problemStatement || problemTitle);
  if (!normalizedSubject || !normalizedTitle) {
    const error = new Error("Select a subject and enter a problem statement.");
    error.status = 400;
    throw error;
  }

  const casualInput = String(problemStatement || problemTitle || "").trim().toLowerCase();
  const casualInputs = ["hi", "hello", "hey", "kay kartoy", "test", "asdf"];
  if (casualInput.length < 6 || casualInputs.includes(casualInput)) {
    const error = new Error(
      "Please enter a valid programming problem statement to get step-by-step logic."
    );
    error.status = 400;
    throw error;
  }

  const cacheKey = `${normalizedSubject.toLowerCase()}|${normalizedTitle}`;
  if (memoryHintCache.has(cacheKey)) {
    return { ...memoryHintCache.get(cacheKey), cached: true };
  }

  const stored = await HintCache.findOne({ cacheKey }).lean();
  if (stored?.payload) {
    memoryHintCache.set(cacheKey, stored.payload);
    return { ...stored.payload, cached: true };
  }

  const prompt = `You are a Socratic tutor for first-year Indian students.

Subject: ${normalizedSubject}
Problem title: ${problemTitle}
Problem statement: ${problemStatement || problemTitle}

STRICT GUARDRAILS:
- Answer any legitimate programming or web-development question in ${normalizedSubject}, regardless of topic.
- Politely refuse completely off-topic non-coding chat, such as jokes or personal questions, while preserving the JSON response format.
- Teach thinking only. Never output complete code, code snippets, syntax, selectors, tags, or copy-pasteable solutions.
- logicSteps: 4 to 7 short plain-language steps in English and Marathi.
- conceptsNeeded: 4 to 8 concept names only.
- edgeCases: 3 to 6 realistic traps for this exact problem.
- Adapt examples and terminology to ${normalizedSubject}.
- Return JSON only matching the schema.
`;

  const payload = await generateJson({
    mode: "hint",
    prompt,
    schema: hintSchema,
    temperature: 0.3,
  });
  const clean = cleanHintPayload(payload);

  memoryHintCache.set(cacheKey, clean);
  await HintCache.findOneAndUpdate(
    { cacheKey },
    {
      cacheKey,
      subject: normalizedSubject,
      problemTitle: String(problemTitle || problemStatement).trim(),
      payload: clean,
    },
    { upsert: true }
  );

  return { ...clean, cached: false };
}

function validateVivaQuestions(questions) {
  if (!Array.isArray(questions) || questions.length !== 5) {
    throw new Error("Viva generation did not return exactly 5 questions.");
  }

  return questions.map((item, index) => {
    const question = String(item?.question || "").trim();
    const options = Array.isArray(item?.options)
      ? item.options.slice(0, 4).map((option) => String(option || "").trim())
      : [];
    const correctIndex = Number(item?.correctIndex);
    const lowerQuestion = question.toLowerCase();
    const lowerOptions = options.map((option) => option.toLowerCase());

    if (
      !question ||
      question.split("\n").length > 2 ||
      question.length > 240 ||
      !lowerQuestion.includes("your") && !lowerQuestion.includes("you")
    ) {
      throw new Error("Viva generation produced a non-compliant question.");
    }
    if (
      lowerQuestion.includes("all of the above") ||
      lowerQuestion.includes("none of the above") ||
      lowerQuestion.includes("which is not") ||
      lowerQuestion.includes("which of these is not")
    ) {
      throw new Error("Viva generation produced a forbidden question.");
    }
    if (
      !Array.isArray(item?.options) ||
      item.options.length !== 4 ||
      options.some((option) => !option) ||
      lowerOptions.some(
        (option) =>
          option.includes("all of the above") ||
          option.includes("none of the above")
      ) ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      throw new Error("Viva generation produced invalid options.");
    }

    return {
      questionId: `q${index + 1}`,
      question,
      options,
      correctIndex,
    };
  });
}

export async function generateVivaQuestions({ subject, problemTitle, code }) {
  const normalizedSubject = String(subject || "").trim();
  const normalizedCode = String(code || "").replace(/\r\n/g, "\n").trim();
  if (!normalizedSubject || !normalizedCode) {
    const error = new Error("Select a subject and submit code.");
    error.status = 400;
    throw error;
  }

  const numbered = normalizedCode
    .split("\n")
    .map((line, index) => `${String(index + 1).padStart(3, " ")} | ${line}`)
    .join("\n");

  const prompt = `You are a strict viva examiner for first-year Indian students.

Subject: ${normalizedSubject}
Assignment: ${problemTitle}

Student's actual submitted code (line numbers included):
${numbered}

Create EXACTLY 5 short multiple-choice questions.

ANTI-HALLUCINATION RULES:
1. Every question MUST directly reference actual variable names, line logic, conditions, HTML/CSS tags/selectors, or JavaScript behavior present in the code above.
2. Use simple direct "you/your code" phrasing. Example: "In your code, what happens if marks is 90?"
3. No trick questions, no "Which is NOT", no "All of the above", no "None of the above", and no question longer than 2 lines.
4. Adapt automatically to ${normalizedSubject}.
5. Every question has exactly 4 short options and one correct answer.
6. Never ask generic textbook theory. Never mention code not present in the submitted code.

Return JSON only with a "questions" array.`;

  const payload = await generateJson({
    mode: "viva",
    prompt,
    schema: vivaSchema,
    temperature: 0.2,
  });

  return validateVivaQuestions(payload?.questions);
}

export function toPublicQuestions(questions) {
  return questions.map(({ questionId, question, options }) => ({
    questionId,
    question,
    options,
  }));
}

export function getQueueStatus() {
  return { waiting: 0, active: 0 };
}
