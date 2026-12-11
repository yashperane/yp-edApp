process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "smoke-admin-pass";
process.env.JWT_SECRET = process.env.JWT_SECRET || "codeverify-dev-secret-change-me";

const { adminAuth } = await import("../src/middleware/adminAuth.js");
const { signAuthToken } = await import("../src/middleware/auth.js");

const teacherToken = signAuthToken({ _id: "507f1f77bcf86cd799439011", email: "t@example.com", role: "teacher" });
const studentToken = signAuthToken({ _id: "507f1f77bcf86cd799439022", email: "s@example.com", role: "student" });

function attempt(label, headers) {
  const req = { headers };
  let nextCalled = false;
  let statusCode = null;
  let bodyError = null;
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { bodyError = body?.error || null; return this; },
  };
  adminAuth(req, res, () => { nextCalled = true; });
  console.log(`${label}: next=${nextCalled} status=${statusCode} error=${bodyError}`);
  return nextCalled;
}

const results = [
  attempt("TEACHER_JWT    ", { authorization: `Bearer ${teacherToken}` }) === true,
  attempt("STUDENT_JWT    ", { authorization: `Bearer ${studentToken}` }) === false,
  attempt("ADMIN_PASSWORD ", { "x-admin-password": process.env.ADMIN_PASSWORD }) === true,
  attempt("WRONG_PASSWORD ", { "x-admin-password": "nope" }) === false,
  attempt("NO_HEADERS     ", {}) === false,
];

console.log(results.every(Boolean) ? "ADMINAUTH_SMOKE_PASS" : "ADMINAUTH_SMOKE_FAIL");
process.exit(results.every(Boolean) ? 0 : 1);
