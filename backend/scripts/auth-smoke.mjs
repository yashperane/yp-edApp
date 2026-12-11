import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = process.env.JWT_SECRET || "codeverify_persistent_secret_2026";
process.env.TEACHER_SECRET_CODE = process.env.TEACHER_SECRET_CODE || "BCA2026";

const { User, toPublicUser } = await import("../src/models/User.js");
const { signAuthToken } = await import("../src/middleware/auth.js");

const hash = await bcrypt.hash("password123", await bcrypt.genSalt(10));
console.log("HASH_PREFIX_OK", hash.startsWith("$2"));
console.log("COMPARE_OK", await bcrypt.compare("password123", hash));
console.log("COMPARE_BAD_REJECTED", !(await bcrypt.compare("wrong", hash)));

const decoded = jwt.decode(signAuthToken({ _id: "507f1f77bcf86cd799439011", email: "a@b.com", role: "student" }));
console.log("TOKEN_EXP_DAYS", Math.round((decoded.exp - decoded.iat) / 86400));
console.log("TOKEN_VERIFY_OK", jwt.verify(signAuthToken({ _id: "x1", email: "a@b.com", role: "teacher" }), process.env.JWT_SECRET).role === "teacher");

console.log("TEACHER_EXPECTED_KEY", process.env.TEACHER_SECRET_CODE || "BCA2026");

const publicUser = toPublicUser({
  _id: "507f1f77bcf86cd799439011",
  name: "Test Student",
  email: "student@example.com",
  password: hash,
  role: "student",
  rollNo: "101",
  department: "",
});
console.log("PUBLIC_USER_KEYS", Object.keys(publicUser).sort().join(","));
console.log("PUBLIC_USER_NO_PASSWORD", !("password" in publicUser));

const studentDoc = new User({ name: "No Roll", email: "x@y.com", password: "password123", role: "student" });
let studentRollRequired = false;
try {
  await studentDoc.validate();
} catch (error) {
  studentRollRequired = Boolean(error?.errors?.rollNo);
}
console.log("STUDENT_ROLL_REQUIRED", studentRollRequired);

const teacherDoc = new User({ name: "Teacher One", email: "t@y.com", password: "password123", role: "teacher", department: "CS" });
let teacherNoRollOk = true;
try {
  await teacherDoc.validate();
} catch (error) {
  teacherNoRollOk = !error?.errors?.rollNo;
}
console.log("TEACHER_NO_ROLL_OK", teacherNoRollOk);
