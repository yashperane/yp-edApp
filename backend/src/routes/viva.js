import { Router } from "express";
import crypto from "crypto";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { VivaSession } from "../models/VivaSession.js";
import { Submission } from "../models/Submission.js";
import { generateVivaQuestions, getQueueStatus, toPublicQuestions } from "../services/gemini.js";
import { validateCSubmission } from "../utils/cValidator.js";
import { generateVerificationId, sanitizeStudentName } from "../utils/normalize.js";

export const vivaRouter = Router();

vivaRouter.post("/start", createRateLimiter({ windowMs: 30_000 }), async (req, res) => {
  try {
    const studentName = sanitizeStudentName(req.body?.studentName);
    const rollNo = Number(req.body?.rollNo);
    const problemTitle = String(req.body?.problemTitle || "").trim();
    const check = validateCSubmission(req.body?.code);

    if (!studentName) {
      return res.status(400).json({ error: "Enter your full name." });
    }
    if (!Number.isInteger(rollNo) || rollNo < 1 || rollNo > 60) {
      return res.status(400).json({ error: "Roll number must be an integer from 1 to 60." });
    }
    if (!problemTitle) {
      return res.status(400).json({ error: "Enter the assignment title." });
    }
    if (!check.ok) {
      return res.status(check.status).json({ error: check.message });
    }

    const questions = await generateVivaQuestions({
      problemTitle,
      code: check.code,
    });

    const sessionId = crypto.randomUUID();
    await VivaSession.create({
      sessionId,
      studentName,
      rollNo,
      problemTitle,
      submittedCode: check.code,
      questions,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    res.json({
      sessionId,
      studentName,
      rollNo,
      problemTitle,
      expiresInMinutes: 15,
      questions: toPublicQuestions(questions),
      queue: getQueueStatus(),
    });
  } catch (error) {
    res.status(503).json({
      error: error.message || "Analyzing your logic... High lab traffic, please wait a few seconds.",
      queued: true,
      queue: getQueueStatus(),
    });
  }
});

export async function verifyAnswersHandler(req, res) {
  try {
    const sessionId = String(req.body?.sessionId || "").trim();
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    if (!sessionId) {
      return res.status(400).json({ error: "Missing viva session. Generate questions again." });
    }

    if (answers.length !== 3) {
      return res.status(400).json({ error: "Answer all 3 questions before verification." });
    }

    const session = await VivaSession.findOneAndUpdate(
      {
        sessionId,
        consumed: false,
        expiresAt: { $gte: new Date() },
      },
      { $set: { consumed: true } },
      { new: true }
    );
    if (!session) {
      const existing = await VivaSession.findOne({ sessionId }).lean();
      if (existing?.consumed) {
        return res.status(409).json({ error: "These questions were already submitted. Start a new viva." });
      }
      return res.status(410).json({ error: "This viva session expired. Start a new verification." });
    }
    const answerMap = new Map(
      answers.map((item) => [String(item.questionId), Number(item.selectedIndex)])
    );

    let score = 0;
    session.questions.forEach((question) => {
      if (answerMap.get(question.questionId) === question.correctIndex) {
        score += 1;
      }
    });

    if (score !== 3) {
      return res.json({
        passed: false,
        score,
        total: 3,
        message: `You scored ${score}/3. Re-read your own code and try a new viva. Answer keys are never shown.`,
      });
    }

    let uniqueVerificationId = generateVerificationId();
    for (let i = 0; i < 5; i += 1) {
      const exists = await Submission.exists({ uniqueVerificationId });
      if (!exists) break;
      uniqueVerificationId = generateVerificationId();
    }

    const record = await Submission.create({
      studentName: session.studentName,
      rollNo: session.rollNo,
      problemTitle: session.problemTitle,
      submittedCode: session.submittedCode,
      score,
      verifiedAt: new Date(),
      uniqueVerificationId,
    });

    res.json({
      passed: true,
      score,
      total: 3,
      receipt: {
        studentName: record.studentName,
        rollNo: record.rollNo,
        problemTitle: record.problemTitle,
        score: record.score,
        verifiedAt: record.verifiedAt,
        uniqueVerificationId: record.uniqueVerificationId,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not verify answers." });
  }
}

vivaRouter.post("/verify-answers", createRateLimiter({ windowMs: 30_000 }), verifyAnswersHandler);
