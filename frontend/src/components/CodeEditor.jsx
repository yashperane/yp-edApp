export default function CodeEditor({ value, onChange, minHeight = "280px" }) {
  const lines = value.split("\n");
  const count = Math.max(lines.length, 8);

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-950">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-xs text-slate-400">
        <span>student_program.c</span>
        <span>{lines.filter(Boolean).length} non-empty lines</span>
      </div>
      <div className="flex" style={{ minHeight }}>
        <pre className="select-none border-r border-white/10 bg-slate-900/80 px-3 py-3 text-right font-mono text-xs leading-6 text-slate-500">
          {Array.from({ length: count }, (_, i) => i + 1).join("\n")}
        </pre>
        <textarea
          className="w-full resize-y bg-transparent px-3 py-3 font-mono text-sm leading-6 text-emerald-100 outline-none"
          spellCheck="false"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`#include <stdio.h>\nint main() {\n    /* paste your C code */\n    return 0;\n}`}
        />
      </div>
    </div>
  );
}
