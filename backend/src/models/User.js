import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ["student", "teacher"],
      default: "student",
    },
    rollNo: {
      type: String,
      trim: true,
      // Required ONLY for students (teachers have no roll number).
      required: function requireRollNoForStudents() {
        return this.role === "student";
      },
    },
    department: { type: String, trim: true },
  },
  { timestamps: true }
);

// rollNo is required ONLY for students.
userSchema.pre("validate", function enforceStudentRollNo() {
  if (this.role === "student" && !this.rollNo) {
    this.invalidate("rollNo", "Roll number is required for students.");
  }
});

// Hash the password with bcryptjs before saving (only when it changed).
// NOTE: modern Mongoose async hooks must NOT take or call next() —
// doing so throws "next is not a function". Just await and return.
userSchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) {
    return;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

export function toPublicUser(user) {
  if (!user) return null;
  const record = typeof user.toObject === "function" ? user.toObject() : user;
  return {
    id: record._id,
    name: record.name,
    email: record.email,
    role: record.role,
    rollNo: record.rollNo || "",
    department: record.department || "",
  };
}

export const User = mongoose.model("User", userSchema);
