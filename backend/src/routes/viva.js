import { Router } from "express";
import crypto from "crypto";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { VivaSession } from "../models/VivaSession.js";
import { Submission } from "../models/Submission.js";
import {
  generateVivaQuestions,
  getQueueStatus,
  toPublicQuestions,
} from "../services/aiService.js";
import { validateSubmittedCode } from "../utils/cValidator.js";
import {
  createSecurityHash,
  generateVerificationId,
  normalizeViolations,
  sanitizeStudentName,
  verifySecurityHash,
} from "../utils/normalize.js";

export const vivaRouter = Router();

const SUBJECTS = ["C Programming", "HTML & CSS", "JavaScript"];

vivaRouter.post("/start", createRateLimiter({ windowMs: 30_000 }), async (req, res) => {
  try {
    const studentName = sanitizeStudentName(req.body?.studentName);
    const rollNo = String(req.body?.rollNo || "").trim().slice(0, 50);
    const subject = String(req.body?.subject || "").trim();
    const assignmentTitle = String(req.body?.assignmentTitle || "").trim();
    const totalQuestions = Number(req.body?.totalQuestions);
    const questionNumber = Number(req.body?.questionNumber);
    const questionStatement = String(req.body?.questionStatement || "").trim();
    const check = validateSubmittedCode(subject, req.body?.code);

    if (!studentName) {
      return res.status(400).json({ error: "Enter your full name." });
    }
    if (!rollNo) {
      return res.status(400).json({ error: "Enter your roll number." });
    }
    if (!SUBJECTS.includes(subject)) {
      return res.status(400).json({ error: "Select a supported subject." });
    }
    if (!assignmentTitle) {
      return res.status(400).json({ error: "Enter the assignment title." });
    }
    if (!Number.isInteger(totalQuestions) || totalQuestions < 1 || totalQuestions > 100) {
      return res.status(400).json({ error: "Total questions must be a whole number from 1 to 100." });
    }
    if (
      !Number.isInteger(questionNumber) ||
      questionNumber < 1 ||
      questionNumber > totalQuestions
    ) {
      return res.status(400).json({ error: "Select a valid question number." });
    }
    if (!questionStatement) {
      return res.status(400).json({ error: "Enter the question statement." });
    }
    if (!check.ok) {
      return res.status(check.status).json({ error: check.message });
    }

    const questions = await generateVivaQuestions({
      subject,
      problemTitle: `${assignmentTitle} - Question ${questionNumber}`,
      code: check.code,
    });

    const sessionId = crypto.randomUUID();
    await VivaSession.create({
      sessionId,
      studentName,
      rollNo,
      subject,
      assignmentTitle,
      totalQuestions,
      questionNumber,
      questionStatement,
      submittedCode: check.code,
      questions,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    res.json({
      sessionId,
      studentName,
      rollNo,
      subject,
      assignmentTitle,
      totalQuestions,
      questionNumber,
      questionStatement,
      expiresInMinutes: 15,
      questions: toPublicQuestions(questions),
      queue: getQueueStatus(),
    });
  } catch (error) {
    res.status(error.status || 503).json({
      error: error.message || "AI service unavailable. Please try again.",
      queued: true,
      queue: getQueueStatus(),
    });
  }
});

export async function verifyAnswersHandler(req, res) {
  try {
    const sessionId = String(req.body?.sessionId || "").trim();
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const violations = normalizeViolations(req.body?.violations || req.body?.integrityLog);

    if (!sessionId) {
      return res.status(400).json({ error: "Missing viva session. Generate questions again." });
    }
    if (answers.length !== 5) {
      return res.status(400).json({ error: "Answer all 5 questions before verification." });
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

    if (score < 4) {
      return res.json({
        passed: false,
        score,
        total: 5,
        message: `You scored ${score}/5. Re-read your own code and try a new viva. Answer keys are never shown.`,
      });
    }

    const identity = {
      studentName: session.studentName,
      rollNo: session.rollNo,
      subject: session.subject,
      assignmentTitle: session.assignmentTitle,
    };
    let record = await Submission.findOne(identity);

    if (!record) {
      let uniqueVerificationId = generateVerificationId();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const exists = await Submission.exists({ uniqueVerificationId });
        if (!exists) break;
        uniqueVerificationId = generateVerificationId();
      }

      record = new Submission({
        ...identity,
        totalQuestions: session.totalQuestions,
        uniqueVerificationId,
        securityHash: "pending",
        completedQuestions: [],
      });
    }
    record.totalQuestions = session.totalQuestions;

    const alreadyCompleted = record.completedQuestions.some(
      (item) => item.questionNumber === session.questionNumber
    );
    if (!alreadyCompleted) {
      record.completedQuestions.push({
        questionNumber: session.questionNumber,
        questionStatement: session.questionStatement,
        submittedCode: session.submittedCode,
        score,
        vivaScore: `${score}/5`,
        status: "Passed",
        violations,
        verifiedAt: new Date(),
      });
    }

    record.securityHash = createSecurityHash(record);
    await record.save();

    res.json({
      passed: true,
      score,
      total: 5,
      receipt: toPublicReport(record),
    });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || "Could not verify answers." });
  }
}

export async function publicVerifyHandler(req, res) {
  try {
    const verificationId = String(req.params.verificationId || "").trim();
    const record = await Submission.findOne({ uniqueVerificationId: verificationId }).lean();
    if (!record) {
      return res.status(404).json({ error: "No verified report card found for this ID." });
    }
    if (!verifySecurityHash(record)) {
      return res.status(409).json({ error: "This report card failed its integrity check." });
    }
    res.json({ verified: true, report: toPublicReport(record) });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not verify report card." });
  }
}

function toPublicReport(record) {
  const report = record.toObject ? record.toObject() : record;
  return {
    studentName: report.studentName,
    rollNo: report.rollNo,
    subject: report.subject,
    assignmentTitle: report.assignmentTitle,
    totalQuestions: report.totalQuestions,
    uniqueVerificationId: report.uniqueVerificationId,
    securityHash: report.securityHash,
    completedQuestions: [...(report.completedQuestions || [])].sort(
      (a, b) => a.questionNumber - b.questionNumber
    ),
  };
}

vivaRouter.post("/verify-answers", createRateLimiter({ windowMs: 30_000 }), verifyAnswersHandler);
