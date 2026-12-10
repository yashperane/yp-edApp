import { useMemo, useState } from "react";
import { BookOpen, Lightbulb, ListChecks, Loader2, Sparkles } from "lucide-react";
import { fetchHints } from "../api.js";
import { LAB_PROBLEMS } from "../problems.js";

export default function HintTutor() {
  const [problemTitle, setProblemTitle] = useState(LAB_PROBLEMS[0]);
  const [customProblem, setCustomProblem] = useState("");
  const [hints, setHints] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const selected = useMemo(() => customProblem.trim() || problemTitle, [customProblem, problemTitle]);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await fetchHints({
        problemTitle: selected,
        problemStatement: selected,
      });
      setHints(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[1.1fr_1.2fr]">
      <form className="card p-5 sm:p-6" onSubmit={onSubmit}>
        <div className="mb-4 flex items-center gap-2 text-cyan-300">
          <Lightbulb size={18} />
          <h2 className="text-lg font-semibold text-white">Mode 1 · Socratic Hint Tutor</h2>
        </div>
        <p className="mb-5 text-sm leading-6 text-slate-400">
          Ask for thinking steps before you write code. The AI is blocked from giving C syntax or
          copy-paste solutions. Steps come in English and Marathi.
        </p>

        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Lab problem
        </label>
        <select className="input mb-4" value={problemTitle} onChange={(e) => setProblemTitle(e.target.value)}>
          {LAB_PROBLEMS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Or type your own problem
        </label>
        <textarea
          className="input mb-4 min-h-24"
          placeholder="Example: Check whether a year is a leap year"
          value={customProblem}
          onChange={(e) => setCustomProblem(e.target.value)}
        />

        {error ? <p className="mb-4 rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}

        <button className="btn-primary w-full" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" size={16} /> : <Sparkles size={16} />}
          {loading ? "High lab traffic, please wait a few seconds..." : "Get logic steps (no C code)"}
        </button>
        {hints?.cached ? (
          <p className="mt-3 text-center text-xs text-emerald-300">Served from class cache — no extra Gemini call.</p>
        ) : null}
      </form>

      <div className="card p-5 sm:p-6">
        {!hints ? (
          <div className="flex h-full min-h-72 flex-col items-center justify-center text-center text-slate-400">
            <BookOpen className="mb-3 text-cyan-300" />
            <p>Hints will appear here. Use them to write the program yourself in Turbo C / VS Code.</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-semibold text-white">
                <ListChecks size={16} className="text-cyan-300" /> Logic steps
              </h3>
              <ol className="space-y-3">
                {hints.logicSteps.map((step, index) => (
                  <li key={`${step.english}-${index}`} className="rounded-xl border border-white/10 bg-slate-950/50 p-3">
                    <p className="text-sm text-slate-200">
                      <span className="mr-2 font-mono text-cyan-300">{index + 1}.</span>
                      {step.english}
                    </p>
                    <p className="mt-1 text-sm text-emerald-200/90">{step.marathi}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <h3 className="mb-2 font-semibold text-white">Concepts you must know</h3>
              <div className="flex flex-wrap gap-2">
                {hints.conceptsNeeded.map((concept) => (
                  <span key={concept} className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100">
                    {concept}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 font-semibold text-white">Edge cases</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
                {hints.edgeCases.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
