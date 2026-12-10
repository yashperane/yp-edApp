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
    const filter = buildFilter(req.query);
    const submissions = await Submission.find(filter).sort({ updatedAt: -1 }).lean();
    const subjects = await Submission.distinct("subject");
    const assignments = await Submission.distinct("assignmentTitle");

    res.json({ submissions, subjects, assignments });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not load submissions." });
  }
});

adminRouter.get("/export.csv", async (req, res) => {
  try {
    const submissions = await Submission.find(buildFilter(req.query))
      .sort({ rollNo: 1, updatedAt: -1 })
      .lean();
    const header = [
      "uniqueVerificationId",
      "studentName",
      "rollNo",
      "subject",
      "assignmentTitle",
      "totalQuestions",
      "completedQuestions",
      "securityHash",
    ];
    const rows = submissions.map((row) =>
      [
        csv(row.uniqueVerificationId),
        csv(row.studentName),
        csv(row.rollNo),
        csv(row.subject),
        csv(row.assignmentTitle),
        row.totalQuestions,
        csv(row.completedQuestions.map((item) => item.questionNumber).join("|")),
        csv(row.securityHash),
      ].join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=codeverify-submissions.csv");
    res.send(`${header.join(",")}\n${rows.join("\n")}`);
  } catch (error) {
    res.status(500).json({ error: error.message || "CSV export failed." });
  }
});

function buildFilter(query) {
  const filter = {};
  const rollNo = String(query.rollNo || "").trim();
  const subject = String(query.subject || "").trim();
  const assignmentTitle = String(query.assignmentTitle || "").trim();

  if (rollNo) filter.rollNo = rollNo;
  if (subject) filter.subject = subject;
  if (assignmentTitle) {
    filter.assignmentTitle = { $regex: assignmentTitle, $options: "i" };
  }
  return filter;
}

function csv(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }
  return text;
}
