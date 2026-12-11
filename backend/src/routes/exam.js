import { Router } from "express";
import { ExamRoom, EXAM_SUBJECTS } from "../models/ExamRoom.js";
import { ExamSubmission } from "../models/ExamSubmission.js";
import { protect, requireRole } from "../middleware/auth.js";
import { gradeFullExamBatch } from "../services/examGrading.js";

export const examRouter = Router();

const teacherOnly = [protect, requireRole("teacher")];
const studentOnly = [protect, requireRole("student")];

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode() {
  return `ROOM-${Array.from({ length: 3 }, () => ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)]).join("")}`;
}

async function createUniqueRoomCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const roomCode = generateRoomCode();
    const exists = await ExamRoom.exists({ roomCode });
    if (!exists) return roomCode;
  }
  const error = new Error("Could not generate a unique room code. Please try again.");
  error.status = 503;
  throw error;
}

function normalizeRoomCode(value) {
  return String(value || "").trim().toUpperCase();
}

function normalizeTimeLimitMinutes(value) {
  if (value === null || value === undefined || value === "") return null;
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.min(120, Math.round(minutes * 10) / 10);
}

function normalizeQuestions(rawQuestions) {
  const items = Array.isArray(rawQuestions) ? rawQuestions : [];
  const questions = items
    .map((item, index) => {
      const prompt = String(item?.prompt || item?.questionStatement || "").trim();
      const maxMarks = Number(item?.maxMarks);
      return {
        questionNumber: Number(item?.questionNumber) || index + 1,
        prompt,
        maxMarks: Number.isFinite(maxMarks) && maxMarks > 0 ? maxMarks : 10,
        timeLimitMinutes: normalizeTimeLimitMinutes(item?.timeLimitMinutes),
      };
    })
    .filter((item) => item.prompt)
    .sort((a, b) => a.questionNumber - b.questionNumber)
    .map((item, index) => ({ ...item, questionNumber: index + 1 }));
  return questions;
}

function publicRoom(room) {
  const record = room?.toObject ? room.toObject() : room;
  return {
    _id: record._id,
    roomCode: record.roomCode,
    title: record.title,
    subject: record.subject,
    durationMinutes: record.durationMinutes,
    questions: (record.questions || []).map((q) => ({
      questionNumber: q.questionNumber,
      prompt: q.prompt,
      maxMarks: q.maxMarks ?? 10,
      timeLimitMinutes: q.timeLimitMinutes ?? null,
    })),
    isActive: record.isActive,
    createdAt: record.createdAt,
    teacherName: record.teacherName || "",
    createdBy: record.createdBy,
  };
}

async function withTeacherNames(rooms) {
  const creatorIds = [...new Set(rooms.map((room) => String(room.createdBy || "")).filter(Boolean))];
  if (!creatorIds.length) return rooms;
  const { User } = await import("../models/User.js");
  const teachers = await User.find({ _id: { $in: creatorIds } }).select("name").lean();
  const nameById = new Map(teachers.map((teacher) => [String(teacher._id), teacher.name]));
  return rooms.map((room) => ({ ...room, teacherName: nameById.get(String(room.createdBy)) || "" }));
}

function publicSubmission(submission) {
  const record = submission?.toObject ? submission.toObject() : submission;
  return {
    _id: record._id,
    roomId: record.roomId,
    roomCode: record.roomCode,
    studentId: record.studentId,
    studentName: record.studentName,
    rollNo: record.rollNo,
    answers: (record.answers || []).map((a) => ({
      questionNumber: a.questionNumber,
      code: a.code || "",
      score: a.score ?? 0,
      feedback: a.feedback || "",
    })),
    totalScore: record.totalScore ?? 0,
    maxTotalScore: record.maxTotalScore ?? 0,
    violations: {
      tabSwitches: record.violations?.tabSwitches ?? 0,
      copyPasteAttempts: record.violations?.copyPasteAttempts ?? 0,
      screenshotAttempts: record.violations?.screenshotAttempts ?? 0,
      logs: record.violations?.logs || [],
    },
    status: record.status,
    startedAt: record.startedAt,
    submittedAt: record.submittedAt || null,
  };
}

// POST /api/exam/create (Teacher only)
examRouter.post("/create", ...teacherOnly, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const subject = String(req.body?.subject || "").trim();
    const durationMinutes = Number(req.body?.durationMinutes);
    const questions = normalizeQuestions(req.body?.questions);

    if (!title) return res.status(400).json({ error: "Enter an exam title." });
    if (!EXAM_SUBJECTS.includes(subject)) {
      return res.status(400).json({ error: `Select a supported subject (${EXAM_SUBJECTS.join(", ")}).` });
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) {
      return res.status(400).json({ error: "Duration must be between 1 and 600 minutes." });
    }
    if (!questions.length) {
      return res.status(400).json({ error: "Add at least one question with a prompt." });
    }

    const roomCode = await createUniqueRoomCode();
    const room = await ExamRoom.create({
      roomCode,
      title,
      subject,
      durationMinutes,
      questions,
      createdBy: req.user._id,
      isActive: true,
    });

    return res.status(201).json({ room: publicRoom(room) });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not create exam room." });
  }
});

// GET /api/exam/my-rooms (Teacher only)
examRouter.get("/my-rooms", ...teacherOnly, async (req, res) => {
  try {
    const rooms = await ExamRoom.find({ createdBy: req.user._id }).sort({ createdAt: -1 }).lean();
    const named = await withTeacherNames(rooms);
    return res.json({ rooms: named.map(publicRoom) });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not load your exam rooms." });
  }
});

// GET /api/exam/my-history (Student only) — all of this student's exam submissions.
// Declared before the /:roomCode routes so "my-history" is never parsed as a code.
examRouter.get("/my-history", ...studentOnly, async (req, res) => {
  try {
    const submissions = await ExamSubmission.find({ studentId: req.user._id })
      .sort({ submittedAt: -1, startedAt: -1 })
      .lean();

    const roomIds = [...new Set(submissions.map((item) => String(item.roomId || "")).filter(Boolean))];
    const rooms = roomIds.length ? await ExamRoom.find({ _id: { $in: roomIds } }).lean() : [];
    const namedRooms = await withTeacherNames(rooms);
    const roomById = new Map(namedRooms.map((room) => [String(room._id), publicRoom(room)]));

    return res.json({
      submissions: submissions.map((submission) => ({
        ...publicSubmission(submission),
        room: roomById.get(String(submission.roomId)) || null,
      })),
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not load your past exams." });
  }
});

// PATCH /api/exam/:roomCode/toggle (Teacher only, own rooms only)
examRouter.patch("/:roomCode/toggle", ...teacherOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const room = await ExamRoom.findOne({ roomCode, createdBy: req.user._id });
    if (!room) return res.status(404).json({ error: "Exam room not found." });

    if (typeof req.body?.isActive === "boolean") room.isActive = req.body.isActive;
    else room.isActive = !room.isActive;

    await room.save();
    return res.json({ room: publicRoom(room) });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not update exam room." });
  }
});

// PATCH /api/exam/:roomCode/questions (Teacher only, own rooms only)
// Live-edit a room's questions — prompts, marks, optional per-question time
// limits, add/remove — even while isActive. In-progress submissions keep their
// drafts (keyed by questionNumber); only future grading uses the new set.
examRouter.patch("/:roomCode/questions", ...teacherOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const room = await ExamRoom.findOne({ roomCode, createdBy: req.user._id });
    if (!room) return res.status(404).json({ error: "Exam room not found." });

    const questions = normalizeQuestions(req.body?.questions);
    if (!questions.length) {
      return res.status(400).json({ error: "Add at least one question with a prompt." });
    }

    room.questions = questions;
    await room.save();

    return res.json({ room: publicRoom(room) });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not update exam questions." });
  }
});

// POST /api/exam/join (Student only) — create or resume the student's submission.
examRouter.post("/join", ...studentOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.body?.roomCode);
    if (!roomCode) return res.status(400).json({ error: "Enter a room code." });

    const room = await ExamRoom.findOne({ roomCode }).lean();
    if (!room) return res.status(404).json({ error: "No exam room found for that code." });
    if (!room.isActive) return res.status(403).json({ error: "This exam room has ended. Contact your teacher." });

    let submission = await ExamSubmission.findOne({ roomId: room._id, studentId: req.user._id });
    if (!submission) {
      submission = await ExamSubmission.create({
        roomId: room._id,
        roomCode: room.roomCode,
        studentId: req.user._id,
        studentName: req.user.name,
        rollNo: req.user.rollNo,
        answers: [],
        totalScore: 0,
        maxTotalScore: (room.questions || []).reduce((sum, q) => sum + (q.maxMarks ?? 10), 0),
        violations: { tabSwitches: 0, copyPasteAttempts: 0, logs: [] },
        status: "in-progress",
      });
    }

    if (submission.status !== "in-progress") {
      return res.status(409).json({
        error: "You have already submitted this exam.",
        submission: publicSubmission(submission),
      });
    }

    const [namedRoom] = await withTeacherNames([room]);
    return res.json({
      room: publicRoom(namedRoom),
      submission: publicSubmission(submission),
      durationMinutes: room.durationMinutes,
      startedAt: submission.startedAt,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "You already submitted this exam." });
    }
    return res.status(error.status || 500).json({ error: error.message || "Could not join exam room." });
  }
});


// POST /api/exam/violation (Student only) — real-time proctoring log.
examRouter.post("/violation", ...studentOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.body?.roomCode);
    const type = String(req.body?.type || "").trim();
    if (!["tabSwitch", "copyPaste", "screenshot"].includes(type)) {
      return res.status(400).json({ error: "Violation type must be 'tabSwitch', 'copyPaste' or 'screenshot'." });
    }

    const room = await ExamRoom.findOne({ roomCode }).lean();
    if (!room) return res.status(404).json({ error: "Exam room not found." });

    const submission = await ExamSubmission.findOne({ roomId: room._id, studentId: req.user._id });
    if (!submission) return res.status(404).json({ error: "Join the exam room first." });
    if (submission.status !== "in-progress") {
      return res.status(409).json({ error: "This exam is already submitted.", submission: publicSubmission(submission) });
    }

    const now = new Date();
    if (type === "tabSwitch") {
      submission.violations.tabSwitches += 1;
      submission.violations.logs.push(`${now.toISOString()} — Tab switch detected`);
    } else if (type === "screenshot") {
      submission.violations.screenshotAttempts = (submission.violations.screenshotAttempts || 0) + 1;
      submission.violations.logs.push(`${now.toISOString()} — Screenshot/print attempt blocked`);
    } else {
      submission.violations.copyPasteAttempts += 1;
      submission.violations.logs.push(`${now.toISOString()} — Copy/paste attempt blocked`);
    }
    submission.violations.logs = submission.violations.logs.slice(-100);
    submission.markModified("violations.logs");
    await submission.save();

    return res.json({
      violations: publicSubmission(submission).violations,
      submission: publicSubmission(submission),
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not log violation." });
  }
});

// POST /api/exam/submit (Student only) — batch AI-grade every answer in ONE
// call (0 calls when all answers are empty), then store.
examRouter.post("/submit", ...studentOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.body?.roomCode);
    const autoSubmitted = req.body?.autoSubmitted === true;
    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];

    const room = await ExamRoom.findOne({ roomCode }).lean();
    if (!room) return res.status(404).json({ error: "Exam room not found." });

    const submission = await ExamSubmission.findOne({ roomId: room._id, studentId: req.user._id });
    if (!submission) return res.status(404).json({ error: "Join the exam room first." });
    if (submission.status !== "in-progress") {
      return res.status(409).json({ error: "This exam was already submitted.", submission: publicSubmission(submission) });
    }

    const answerByNumber = new Map(
      rawAnswers.map((item) => [Number(item?.questionNumber), String(item?.code || "")])
    );

    const questions = [...(room.questions || [])].sort((a, b) => a.questionNumber - b.questionNumber);
    let maxTotalScore = 0;

    // One batch AI call for the whole exam (skipped entirely when every
    // answer is empty — gradeFullExamBatch returns 0s without calling).
    // Safe fallback: if every AI provider fails/times out, never fail the
    // submit — store the student's code with a "pending" evaluation marker
    // and return HTTP 200 exactly like a normal graded submit.
    const PENDING_FEEDBACK = "Submitted successfully. AI evaluation pending.";
    let batchResults;
    try {
      batchResults = await gradeFullExamBatch({
        subject: room.subject,
        answers: questions.map((question) => ({
          questionNumber: question.questionNumber,
          prompt: question.prompt,
          maxMarks: question.maxMarks ?? 10,
          studentCode: answerByNumber.get(question.questionNumber) || "",
        })),
      });
    } catch (aiErr) {
      console.error("AI grading failed — saving submission as pending evaluation:", aiErr?.message || aiErr);
      batchResults = questions.map((question) => ({
        questionNumber: question.questionNumber,
        score: 0,
        feedback: PENDING_FEEDBACK,
      }));
    }
    const resultByNumber = new Map(batchResults.map((row) => [row.questionNumber, row]));

    let totalScore = 0;
    const gradedAnswers = questions.map((question) => {
      const maxMarks = question.maxMarks ?? 10;
      maxTotalScore += maxMarks;
      const graded = resultByNumber.get(question.questionNumber) || { score: 0, feedback: "Graded automatically." };
      totalScore += graded.score;
      return {
        questionNumber: question.questionNumber,
        code: answerByNumber.get(question.questionNumber) || "",
        score: graded.score,
        feedback: graded.feedback,
      };
    });

    submission.answers = gradedAnswers;
    submission.totalScore = Math.round(totalScore * 10) / 10;
    submission.maxTotalScore = maxTotalScore;
    submission.status = autoSubmitted ? "auto-submitted" : "submitted";
    submission.submittedAt = new Date();
    await submission.save();

    const [namedRoom] = await withTeacherNames([room]);
    return res.json({
      passed: true,
      status: submission.status,
      totalScore: submission.totalScore,
      maxTotalScore: submission.maxTotalScore,
      answers: gradedAnswers,
      violations: publicSubmission(submission).violations,
      submission: publicSubmission(submission),
      room: publicRoom(namedRoom),
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not submit exam." });
  }
});

// GET /api/exam/:roomCode/submissions (Teacher only, own room only)
examRouter.get("/:roomCode/submissions", ...teacherOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const room = await ExamRoom.findOne({ roomCode, createdBy: req.user._id }).lean();
    if (!room) return res.status(404).json({ error: "Exam room not found." });

    const submissions = await ExamSubmission.find({ roomId: room._id })
      .sort({ submittedAt: -1, startedAt: -1 })
      .lean();

    return res.json({
      room: publicRoom(room),
      submissions: submissions.map(publicSubmission),
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not load submissions." });
  }
});


// PATCH /api/exam/:roomCode/reset/:studentId (Teacher only, own room only)
// Unlocks a fresh attempt: back to in-progress, answers/scores cleared,
// violations zeroed, timer restarts from the next join.
examRouter.patch("/:roomCode/reset/:studentId", ...teacherOnly, async (req, res) => {
  try {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const room = await ExamRoom.findOne({ roomCode, createdBy: req.user._id }).lean();
    if (!room) return res.status(404).json({ error: "Exam room not found." });

    const submission = await ExamSubmission.findOne({ roomId: room._id, studentId: req.params.studentId });
    if (!submission) return res.status(404).json({ error: "Student has not joined this room yet." });

    submission.answers = [];
    submission.totalScore = 0;
    submission.maxTotalScore = (room.questions || []).reduce((sum, q) => sum + (q.maxMarks ?? 10), 0);
    submission.violations = { tabSwitches: 0, copyPasteAttempts: 0, screenshotAttempts: 0, logs: [] };
    submission.status = "in-progress";
    submission.startedAt = new Date();
    submission.submittedAt = undefined;
    await submission.save();

    return res.json({
      room: publicRoom(room),
      submission: publicSubmission(submission),
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not reset this attempt." });
  }
});
