import { Router } from "express";
import { Feedback } from "../models/Feedback.js";
import { adminAuth } from "../middleware/adminAuth.js";

export const feedbackRouter = Router();

const FEEDBACK_TYPES = ["Feedback", "Bug Report", "Feature Request"];

// Public: anyone (logged in or anonymous) can submit feedback / a bug report.
feedbackRouter.post("/", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const role = String(req.body?.role || "Student").trim() || "Student";
    const contact = String(req.body?.contact || "").trim();
    const type = FEEDBACK_TYPES.includes(req.body?.type) ? req.body.type : "Feedback";
    const message = String(req.body?.message || "").trim();

    if (!name) {
      return res.status(400).json({ error: "Please enter your name." });
    }
    if (!contact) {
      return res.status(400).json({ error: "Please enter your Gmail or contact number." });
    }
    if (!message) {
      return res.status(400).json({ error: "Please write a detailed message." });
    }

    const entry = await Feedback.create({ name, role, contact, type, message });
    return res.status(201).json({ ok: true, feedback: entry });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not save your feedback." });
  }
});

// Admin only (System Admin password header, or a teacher JWT — same
// adminAuth gate as the lab submissions dashboard). Newest first.
feedbackRouter.get("/", adminAuth, async (_req, res) => {
  try {
    const entries = await Feedback.find({}).sort({ createdAt: -1 }).lean();
    return res.json({ feedbacks: entries });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not load feedbacks." });
  }
});
