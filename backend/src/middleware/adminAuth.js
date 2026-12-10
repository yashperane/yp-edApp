export function adminAuth(req, res, next) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return res.status(500).json({ error: "ADMIN_PASSWORD is not configured on the server." });
  }

  const header = req.headers["x-admin-password"];
  const auth = req.headers.authorization || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const provided = header || bearer;

  if (!provided || provided !== expected) {
    return res.status(401).json({ error: "Invalid admin password." });
  }

  next();
}
