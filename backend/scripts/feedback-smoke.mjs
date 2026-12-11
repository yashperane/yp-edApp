// Smoke: Feedback validation, defaults/enum, admin gate on GET /.
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "smoke-admin-pass";
process.env.JWT_SECRET = process.env.JWT_SECRET || "codeverify-dev-secret-change-me";

const { Feedback } = await import("../src/models/Feedback.js");

const doc = new Feedback({ name: "  Aarav  ", contact: "a@example.com", message: "  Great app  " });
const err = doc.validateSync();
if (err) throw new Error(`feedback-defaults: unexpected errors: ${err.message}`);
const checks = {
  roleDefault: doc.role === "Student",
  typeDefault: doc.type === "Feedback",
  nameTrimmed: doc.name === "Aarav",
  messageTrimmed: doc.message === "Great app",
  createdAtDefault: doc.createdAt instanceof Date,
};

const bad = new Feedback({ name: "Aarav", contact: "  ", message: "" });
const badErr = bad.validateSync();
const requiredChecks = {
  missingContactFlagged: Boolean(badErr?.errors?.contact),
  missingMessageFlagged: Boolean(badErr?.errors?.message),
};

const badType = new Feedback({ name: "Aarav", contact: "a@example.com", message: "hi", type: "Spam" });
const typeChecks = {
  invalidTypeRejected: Boolean(badType.validateSync()?.errors?.type),
};

// Route handler gate: import router and exercise GET / protection via adminAuth.
const { adminAuth } = await import("../src/middleware/adminAuth.js");
const { signAuthToken } = await import("../src/middleware/auth.js");

function attempt(label, headers) {
  const req = { headers };
  let nextCalled = false;
  let statusCode = 200;
  let bodyError = null;
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { bodyError = body?.error || null; return this; },
  };
  adminAuth(req, res, () => { nextCalled = true; });
  console.log(`${label}: next=${nextCalled} status=${statusCode} error=${bodyError}`);
  return nextCalled;
}

const teacherToken = signAuthToken({ _id: "64b0000000000000000000a1", role: "teacher" });
const studentToken = signAuthToken({ _id: "64b0000000000000000000a2", role: "student" });
const gateChecks = {
  adminPasswordPasses: attempt("ADMIN_PASSWORD ", { "x-admin-password": process.env.ADMIN_PASSWORD }) === true,
  teacherJwtPasses: attempt("TEACHER_JWT    ", { authorization: `Bearer ${teacherToken}` }) === true,
  studentJwtBlocked: attempt("STUDENT_JWT    ", { authorization: `Bearer ${studentToken}` }) === false,
  noHeadersBlocked: attempt("NO_HEADERS     ", {}) === false,
};

const all = { ...checks, ...requiredChecks, ...typeChecks, ...gateChecks };
console.log(JSON.stringify(all, null, 2));
const pass = Object.values(all).every(Boolean);
console.log(pass ? "FEEDBACK_SMOKE_PASS" : "FEEDBACK_SMOKE_FAIL");
process.exit(pass ? 0 : 1);
