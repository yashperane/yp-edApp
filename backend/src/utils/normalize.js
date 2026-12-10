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
