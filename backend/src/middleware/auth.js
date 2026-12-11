import jwt from "jsonwebtoken";
import { User } from "../models/User.js";

export function getJwtSecret() {
  return process.env.JWT_SECRET || "codeverify-dev-secret-change-me";
}

export function signAuthToken(user) {
  return jwt.sign(
    { sub: String(user._id), email: user.email, role: user.role },
    getJwtSecret(),
    { expiresIn: "30d" }
  );
}

export async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) {
      return res.status(401).json({ error: "Not logged in. Please log in again." });
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }

    req.user = user;
    return next();
  } catch (error) {
    return res.status(500).json({ error: error.message || "Could not verify session." });
  }
}

export function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: "Not logged in. Please log in again." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "This action is not allowed for your role." });
    }
    return next();
  };
}
