import { GoogleGenAI, Type } from "@google/genai";
import { HintCache } from "../models/HintCache.js";
import { normalizeTitle } from "../utils/normalize.js";

const memoryHintCache = new Map();
const queue = [];
let active = 0;
const CONCURRENCY = 1;
const MAX_RETRIES = 3;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }
  return new GoogleGenAI({ apiKey });
}

function getModel() {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(error) {
  const message = String(error?.message || error || "").toLowerCase();
  const status = error?.status || error?.code || error?.statusCode;
  return status === 429 || message.includes("429") || message.includes("resource exhausted") || message.includes("too many requests");
}

async function drainQueue() {
  if (active >= CONCURRENCY || queue.length === 0) return;
  const job = queue.shift();
  active += 1;
  try {
    const result = await job.fn();
    job.resolve(result);
  } catch (error) {
    job.reject(error);
  } finally {
    active -= 1;
    drainQueue();
  }
}

function enqueueGemini(fn) {
  return new Promise((resolve, reject) => {
    queue.push({ fn, resolve, reject });
    drainQueue();
  });
}

export function getQueueStatus() {
  return { waiting: queue.length, active };
}

async function generateJson({ contents, config }) {
  return enqueueGemini(async () => {
    const ai = getClient();
    let lastError;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          model: getModel(),
          contents,
          config,
        });
        const text = response.text;
        if (!text) {
          throw new Error("Gemini returned an empty response.");
        }
        return JSON.parse(text);
      } catch (error) {
        lastError = error;
        if (attempt < MAX_RETRIES && isRateLimitError(error)) {
          const waitMs = 2000 * 2 ** attempt;
          await sleep(waitMs);
          continue;
        }
        throw error;
      }
    }

    throw lastError;
  });
}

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

export async function getSocraticHints({ problemTitle, problemStatement }) {
  const cacheKey = normalizeTitle(problemStatement || problemTitle);
  if (!cacheKey) {
    const error = new Error("Enter a C programming problem statement.");
    error.status = 400;
    throw error;
  }

  if (memoryHintCache.has(cacheKey)) {
    return { ...memoryHintCache.get(cacheKey), cached: true };
  }

  const stored = await HintCache.findOne({ cacheKey }).lean();
  if (stored?.payload) {
    memoryHintCache.set(cacheKey, stored.payload);
    return { ...stored.payload, cached: true };
  }

  const prompt = `You are a Socratic C-programming tutor for BCA first-year students in Maharashtra, India.

Problem title: ${problemTitle}
Problem statement: ${problemStatement || problemTitle}

STRICT GUARDRAILS:
- NEVER output C code, code snippets, function bodies, #include lines, syntax, operators used as a solution, or copy-pasteable statements.
- NEVER write examples like if (year % 4 == 0).
- Teach THINKING only: plain-language algorithm steps.
- logicSteps: 4 to 7 steps. Each step must have simple English AND simple Marathi in Devanagari (you may mix common Hinglish tech words like loop, variable, modulo).
- conceptsNeeded: 4 to 8 key C concepts the student must recall (names only, e.g. "if-else if ladder", "% modulo operator", "logical AND &&").
- edgeCases: 3 to 6 realistic traps for this exact problem.

Return JSON only matching the schema.`;

  const payload = await generateJson({
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: hintSchema,
      temperature: 0.3,
    },
  });

  const clean = {
    logicSteps: Array.isArray(payload.logicSteps) ? payload.logicSteps.slice(0, 8) : [],
    conceptsNeeded: Array.isArray(payload.conceptsNeeded) ? payload.conceptsNeeded.slice(0, 8) : [],
    edgeCases: Array.isArray(payload.edgeCases) ? payload.edgeCases.slice(0, 8) : [],
  };

  memoryHintCache.set(cacheKey, clean);
  await HintCache.findOneAndUpdate(
    { cacheKey },
    { cacheKey, problemTitle: problemTitle.trim(), payload: clean },
    { upsert: true }
  );

  return { ...clean, cached: false };
}

export async function generateVivaQuestions({ problemTitle, code }) {
  const numbered = String(code)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line, index) => `${String(index + 1).padStart(3, " ")} | ${line}`)
    .join("\n");

  const prompt = `You are a strict C-programming viva examiner for a BCA first-year lab.

Assignment: ${problemTitle}

Student's actual C code (line numbers included):
${numbered}

Create EXACTLY 3 multiple-choice questions that can ONLY be answered by reading THIS student's code.
Rules:
- Mention real variable names, conditions, loop bounds, and line numbers from the code.
- Test WHY a line was written, what happens if a condition is changed, or what a variable stores for a specific input.
- Each question must have exactly 4 short options.
- correctIndex is 0, 1, 2, or 3.
- Do NOT ask generic textbook questions.
- Do NOT output extra keys.

Return JSON only.`;

  const payload = await generateJson({
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: vivaSchema,
      temperature: 0.4,
    },
  });

  const questions = Array.isArray(payload.questions) ? payload.questions.slice(0, 3) : [];
  if (questions.length !== 3) {
    throw new Error("Viva generation did not return 3 questions. Please try again.");
  }

  return questions.map((q, index) => {
    const options = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
    while (options.length < 4) options.push("Not applicable");
    const correctIndex = Number.isInteger(q.correctIndex) ? q.correctIndex : 0;
    return {
      questionId: `q${index + 1}`,
      question: String(q.question || `Question ${index + 1}`),
      options,
      correctIndex: Math.min(Math.max(correctIndex, 0), 3),
    };
  });
}

export function toPublicQuestions(questions) {
  return questions.map(({ questionId, question, options }) => ({
    questionId,
    question,
    options,
  }));
}
