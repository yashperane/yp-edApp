export function validateSubmittedCode(subject, code) {
  const raw = String(code || "").replace(/\r\n/g, "\n").trim();
  const lineCount = raw.split("\n").filter((line) => line.trim()).length;
  const hasCodeSyntax = /#include|\bmain\b|\bprintf\b|[{};<>]|=>|\b(function|const|let|var|class|def|import|return)\b/i.test(
    raw
  );

  if (raw.length < 25 || lineCount < 3 || !hasCodeSyntax) {
    return {
      ok: false,
      status: 400,
      message: "Please paste valid code to start the Viva.",
    };
  }
  if (raw.length > 20_000) {
    return {
      ok: false,
      status: 400,
      message: "Submission is too large. Keep it under 20,000 characters.",
    };
  }

  return { ok: true, code: raw, lineCount };
}
