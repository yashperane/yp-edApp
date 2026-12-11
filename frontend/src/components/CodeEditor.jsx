import { blockCopyPaste, blockPasteWithToast } from "../copyPasteGuard";

export default function CodeEditor({ value, onChange, subject = "C Programming", minHeight = "280px" }) {
  const lines = value.split("\n");
  const count = Math.max(lines.length, 8);

  const handlePaste = (event) => blockPasteWithToast(event);
  const handleCopyCut = (event) => blockCopyPaste(event);
  const handleContextMenu = (event) => event.preventDefault();

  return (
    <div className="code-shell">
      <div className="flex items-center justify-between border-b border-zinc-700 px-3 py-2 text-xs text-zinc-400">
        <span>{fileName(subject)}</span>
        <span>{lines.filter(Boolean).length} non-empty lines</span>
      </div>
      <div className="flex" style={{ minHeight }}>
        <pre className="select-none border-r border-zinc-700 bg-zinc-900 px-3 py-3 text-right font-mono text-xs leading-6 text-zinc-400" aria-hidden="true">
          {Array.from({ length: count }, (_, i) => i + 1).join("\n")}
        </pre>
        <textarea
          className="w-full resize-y bg-transparent px-4 py-3 font-mono text-sm leading-relaxed text-zinc-100 outline-none"
          spellCheck="false"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={handlePaste}
          onCopy={handleCopyCut}
          onCut={handleCopyCut}
          onContextMenu={handleContextMenu}
          placeholder={placeholder(subject)}
        />
      </div>
    </div>
  );
}

function fileName(subject) {
  if (subject === "HTML & CSS") return "student_page.html";
  if (subject === "JavaScript") return "student_program.js";
  return "student_program.c";
}

function placeholder(subject) {
  if (subject === "HTML & CSS") {
    return "<div class=\"container\">\n  <p>Your HTML and CSS</p>\n</div>";
  }
  if (subject === "JavaScript") {
    return "const marks = 90;\nif (marks >= 40) {\n  console.log(\"Pass\");\n}";
  }
  return "#include <stdio.h>\nint main() {\n    /* paste your C code */\n    return 0;\n}";
}
