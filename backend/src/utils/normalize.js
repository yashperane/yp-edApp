import crypto from "crypto";

export function normalizeTitle(value = "") {
  return String(value)
    .toLowerCase()
    .replace(/write\s+a\s+c\s+program\s+(to\s+)?/g, "")
    .replace(/c\s+program\s+(to\s+)?/g, "")
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function generateVerificationId() {
  const year = new Date().getFullYear();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `CV-${year}-${suffix}`;
}

export function sanitizeStudentName(name = "") {
  return String(name).replace(/\s+/g, " ").trim().slice(0, 80);
}

export function createSecurityHash(record) {
  const secret = process.env.REPORT_CARD_SECRET;
  if (!secret) {
    throw new Error("REPORT_CARD_SECRET is missing.");
  }

  const completedQuestions = [...(record.completedQuestions || [])]
    .sort((a, b) => a.questionNumber - b.questionNumber)
    .map((item) => ({
      questionNumber: item.questionNumber,
      questionStatement: item.questionStatement,
      submittedCode: item.submittedCode,
      score: item.score,
      vivaScore: item.vivaScore || `${item.score}/5`,
      status: item.status || "Passed",
      violations: {
        tabSwitches: Number(item.violations?.tabSwitches ?? item.violations?.tabSwitchAttempts) || 0,
        copyPasteAttempts: Number(item.violations?.copyPasteAttempts) || 0,
        screenshotAttempts: Number(item.violations?.screenshotAttempts) || 0,
      },
      verifiedAt: new Date(item.verifiedAt).toISOString(),
    }));

  const payload = {
    studentName: record.studentName,
    rollNo: record.rollNo,
    subject: record.subject,
    assignmentTitle: record.assignmentTitle,
    totalQuestions: record.totalQuestions,
    uniqueVerificationId: record.uniqueVerificationId,
    completedQuestions,
  };

  return crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(payload))
    .digest("hex");
}

function safeViolationCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.min(100, Math.trunc(number));
}

export function normalizeViolations(rawViolations) {
  const violations = rawViolations && typeof rawViolations === "object" ? rawViolations : {};
  return {
    tabSwitches: safeViolationCount(violations.tabSwitches ?? violations.tabSwitchAttempts),
    copyPasteAttempts: safeViolationCount(violations.copyPasteAttempts),
    screenshotAttempts: safeViolationCount(violations.screenshotAttempts),
  };
}

export function verifySecurityHash(record) {
  return createSecurityHash(record) === record.securityHash;
}
