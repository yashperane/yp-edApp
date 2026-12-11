export const LANGUAGE_BADGES = {
  "C Programming": "C",
  "HTML & CSS": "</>",
  "HTML/CSS/JS": "</>",
  JavaScript: "JS",
  Python: "PY",
  Java: "JV",
};

// Sleek segmented language bar: bg-zinc-100 p-1 rounded-xl border container,
// monochrome code-tag badges, black active card with guaranteed white text.
export default function SegmentedLanguageSelector({ options, value, onChange, label = "Language" }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-600">{label}</p>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1" role="radiogroup" aria-label={label}>
        {options.map((option) => {
          const active = value === option.name;
          return (
            <button
              key={option.name}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.name)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-zinc-900 text-white shadow-sm hover:bg-zinc-800 hover:text-white"
                  : "text-zinc-700 hover:bg-white/70 hover:text-zinc-900"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1 font-mono text-[10px] font-bold ${
                  active ? "bg-white text-zinc-900" : "bg-zinc-900 text-white"
                }`}
              >
                {LANGUAGE_BADGES[option.name] || option.logo || option.name.slice(0, 2).toUpperCase()}
              </span>
              <span className={active ? "font-semibold text-white" : "font-medium"}>{option.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
