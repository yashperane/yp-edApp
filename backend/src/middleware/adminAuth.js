import jwt from "jsonwebtoken";
import { getJwtSecret } from "./auth.js";

export function adminAuth(req, res, next) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return res.status(500).json({ error: "ADMIN_PASSWORD is not configured on the server." });
  }

  const header = req.headers["x-admin-password"];
  const auth = req.headers.authorization || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const provided = header || bearer;

  // Additive fallback: a logged-in teacher's JWT also grants admin access
  // (teachers already verified with the Teacher Access Key at signup).
  // The ADMIN_PASSWORD check below remains the primary path and is unchanged.
  if (bearer && bearer !== expected) {
    try {
      const payload = jwt.verify(bearer, getJwtSecret());
      if (payload?.role === "teacher") {
        return next();
      }
    } catch {
      // Not a valid JWT — fall through to the password check.
    }
  }

  if (!provided || provided !== expected) {
    return res.status(401).json({ error: "Invalid admin password." });
  }

  next();
}
