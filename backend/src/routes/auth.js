import { Router } from "express";
import { User, toPublicUser } from "../models/User.js";
import { protect, signAuthToken } from "../middleware/auth.js";

export const authRouter = Router();

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

authRouter.post("/signup", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    const role = String(req.body?.role || "student").trim().toLowerCase() || "student";
    const rollNo = String(req.body?.rollNo || "").trim();
    const department = String(req.body?.department || "").trim();
    const teacherKey = String(req.body?.teacherKey || "").trim();

    if (!["student", "teacher"].includes(role)) {
      return res.status(400).json({ error: "Select a valid role." });
    }

    if (!name) {
      return res.status(400).json({ error: "Enter your full name." });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    if (role === "student") {
      // Students: no secret key of any kind.
      if (!rollNo) {
        return res.status(400).json({ error: "Roll number is required for students." });
      }
    } else {
      // Teachers: strict access-key gate.
      const expectedTeacherKey = process.env.TEACHER_SECRET_CODE || "BCA2026";
      if (!teacherKey || teacherKey !== expectedTeacherKey) {
        return res.status(403).json({ error: "Invalid Teacher Access Key. Contact admin." });
      }
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    }

    const user = await User.create({
      name,
      email,
      password,
      role,
      rollNo: role === "student" ? rollNo : "",
      department: role === "teacher" ? department : "",
    });

    return res.status(201).json({
      token: signAuthToken(user),
      user: toPublicUser(user),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    }
    return res.status(error.status || 500).json({ error: error.message || "Could not create account." });
  }
});

authRouter.post("/login", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ error: "Enter your email and password." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const matches = await user.comparePassword(password);
    if (!matches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    return res.json({
      token: signAuthToken(user),
      user: toPublicUser(user),
    });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not log in." });
  }
});

authRouter.get("/me", protect, async (req, res) => {
  return res.json({ user: toPublicUser(req.user) });
});

// Update the logged-in user's profile (and optionally their password).
// Role-scoped fields only: rollNo applies to students, department to teachers.
// When newPassword is provided it is assigned in plaintext and the User
// model's pre-save hook bcrypt-hashes it (only when the path is modified).
authRouter.patch("/profile", protect, async (req, res) => {
  try {
    const user = req.user;
    const name = String(req.body?.name || "").trim();
    const rollNo = String(req.body?.rollNo || "").trim();
    const department = String(req.body?.department || "").trim();
    const newPassword = String(req.body?.newPassword || "");

    if (name) {
      user.name = name;
    }
    if (user.role === "student" && rollNo) {
      user.rollNo = rollNo;
    }
    if (user.role === "teacher" && department) {
      user.department = department;
    }
    if (newPassword) {
      if (newPassword.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters." });
      }
      user.password = newPassword;
    }

    await user.save();
    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    return res.status(error.status || 500).json({ error: error.message || "Could not update profile." });
  }
});

// Permanently delete the logged-in user's own account.
authRouter.delete("/account", protect, async (req, res) => {
  try {
    await User.findByIdAndDelete(req.user._id);
    return res.json({ ok: true, message: "Account deleted." });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || "Could not delete account." });
  }
});
