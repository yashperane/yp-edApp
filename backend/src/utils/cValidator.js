const C_KEYWORDS = [
  "int",
  "char",
  "float",
  "double",
  "void",
  "if",
  "else",
  "for",
  "while",
  "switch",
  "case",
  "return",
  "printf",
  "scanf",
  "include",
  "main",
  "stdio",
  "stdlib",
];

export function validateCSubmission(code) {
  if (!code || !String(code).trim()) {
    return { ok: false, status: 400, message: "Paste your complete C program before starting viva." };
  }

  const raw = String(code).replace(/\r\n/g, "\n");
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 3) {
    return {
      ok: false,
      status: 400,
      message: "Code looks incomplete. Submit at least 3 non-empty lines of C code.",
    };
  }

  const compact = raw.toLowerCase();
  const keywordHits = C_KEYWORDS.filter((word) => compact.includes(word)).length;
  const hasBraces = compact.includes("{") && compact.includes("}");
  const hasSemicolon = compact.includes(";");
  const hasMainOrInclude = compact.includes("main") || compact.includes("#include");

  if (keywordHits < 3 || !hasBraces || !hasSemicolon || !hasMainOrInclude) {
    return {
      ok: false,
      status: 400,
      message:
        "This does not look like C source code. Paste a real C program (with #include / main, braces, and statements).",
    };
  }

  if (raw.length > 20000) {
    return { ok: false, status: 400, message: "Submission is too large. Keep the program under 20,000 characters." };
  }

  return { ok: true, code: raw, lineCount: lines.length };
}
