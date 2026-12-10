import { Router } from "express";
import { adminAuth } from "../middleware/adminAuth.js";
import { Submission } from "../models/Submission.js";

export const adminRouter = Router();

adminRouter.use(adminAuth);

adminRouter.post("/login", (_req, res) => {
  res.json({ ok: true });
});

adminRouter.get("/submissions", async (req, res) => {
  try {
    const rollNo = req.query.rollNo ? Number(req.query.rollNo) : null;
    const title = String(req.query.title || "").trim();
    const filter = {};

    if (Number.isInteger(rollNo) && rollNo >= 1 && rollNo <= 60) {
      filter.rollNo = rollNo;
    }
    if (title) {
      filter.problemTitle = { $regex: title, $options: "i" };
    }

    const submissions = await Submission.find(filter).sort({ verifiedAt: -1 }).lean();
    const titles = await Submission.distinct("problemTitle");

    res.json({ submissions, titles });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not load submissions." });
  }
});

adminRouter.get("/export.csv", async (req, res) => {
  try {
    const rollNo = req.query.rollNo ? Number(req.query.rollNo) : null;
    const title = String(req.query.title || "").trim();
    const filter = {};

    if (Number.isInteger(rollNo) && rollNo >= 1 && rollNo <= 60) {
      filter.rollNo = rollNo;
    }
    if (title) {
      filter.problemTitle = { $regex: title, $options: "i" };
    }

    const submissions = await Submission.find(filter).sort({ rollNo: 1, verifiedAt: -1 }).lean();
    const header = ["uniqueVerificationId", "studentName", "rollNo", "problemTitle", "score", "verifiedAt"];
    const rows = submissions.map((row) =>
      [
        csv(row.uniqueVerificationId),
        csv(row.studentName),
        row.rollNo,
        csv(row.problemTitle),
        row.score,
        csv(new Date(row.verifiedAt).toISOString()),
      ].join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=codeverify-submissions.csv");
    res.send(`${header.join(",")}\n${rows.join("\n")}`);
  } catch (error) {
    res.status(500).json({ error: error.message || "CSV export failed." });
  }
});

function csv(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }
  return text;
}
