import { Router } from "express";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { getQueueStatus, getSocraticHints } from "../services/gemini.js";

export const hintsRouter = Router();

hintsRouter.post("/", createRateLimiter({ windowMs: 30_000 }), async (req, res) => {
  try {
    const problemTitle = String(req.body?.problemTitle || "").trim();
    const problemStatement = String(req.body?.problemStatement || problemTitle).trim();

    if (!problemTitle && !problemStatement) {
      return res.status(400).json({ error: "Select or type a C programming problem first." });
    }

    const hints = await getSocraticHints({
      problemTitle: problemTitle || problemStatement,
      problemStatement,
    });

    res.json({
      problemTitle: problemTitle || problemStatement,
      ...hints,
      queue: getQueueStatus(),
    });
  } catch (error) {
    const status = error.status || (String(error.message).includes("GEMINI_API_KEY") ? 500 : 503);
    res.status(status).json({
      error: error.message || "High lab traffic. Please wait a few seconds and try again.",
      queued: true,
      queue: getQueueStatus(),
    });
  }
});
