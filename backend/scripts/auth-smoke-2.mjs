import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// Simulate the OLD broken hook (async + next param) to prove the original error.
const BrokenProbe = mongoose.model(
  "BrokenProbe",
  new mongoose.Schema({ password: String })
);
BrokenProbe.schema.pre("save", async function brokenHash(next) {
  this.password = await bcrypt.hash(this.password, 10);
  return next();
});

let brokenError = "";
try {
  const doc = new BrokenProbe({ password: "hello" });
  // Run validation + pre-save hooks without a DB connection: invoke kareem directly.
  const hooks = BrokenProbe.schema.s.hooks;
  await hooks.execPre("save", doc, [doc]);
} catch (error) {
  brokenError = error.message;
}
console.log("OLD_HOOK_ERROR:", brokenError || "(none)");

// Now the REAL fixed User model hook.
const { User } = await import("../src/models/User.js");
const user = new User({
  name: "Hook Test",
  email: "hook@example.com",
  password: "password123",
  role: "student",
  rollNo: "101",
});
try {
  const hooks = User.schema.s.hooks;
  await hooks.execPre("save", user, [user]);
  console.log("NEW_HOOK_OK: password hashed =", user.password.startsWith("$2"), "| changed =", user.password !== "password123");
  console.log("LOGIN_COMPARE:", await user.comparePassword("password123"), await user.comparePassword("wrong"));
} catch (error) {
  console.log("NEW_HOOK_ERROR:", error.message);
}

await mongoose.disconnect().catch(() => {});
process.exit(0);
