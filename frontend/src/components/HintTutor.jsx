import { useState } from "react";
import { BookOpen, Lightbulb, ListChecks, Loader2 } from "lucide-react";
import { fetchHints } from "../api.js";
import { createWaterRipple } from "../uiEffects.js";
import { HintSkeleton } from "./Skeleton.jsx";

const SUBJECTS = ["C Programming", "HTML & CSS", "JavaScript"];

export default function HintTutor() {
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [problemStatement, setProblemStatement] = useState("");
  const [hints, setHints] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await fetchHints({
        subject,
        problemTitle: problemStatement,
        problemStatement,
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
          Describe the problem. The tutor gives thinking steps, concepts, and edge cases
          without revealing complete code.
        </p>

        <SubjectPicker value={subject} onChange={setSubject} />

        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Problem statement
        </label>
        <textarea
          className="input mb-4 min-h-28"
          required
          placeholder="Describe the logic or interface you need to build..."
          value={problemStatement}
          onChange={(event) => setProblemStatement(event.target.value)}
        />

        {error ? (
          <p className="status-message error mb-4 rounded-xl px-3 py-2 text-sm" role="alert">
            {error}
          </p>
        ) : null}

        <button
          className={`action-button hint-action w-full ${loading ? "loading" : ""}`}
          disabled={loading}
          onPointerDown={createWaterRipple}
        >
          {loading ? <Loader2 className="animate-spin" size={16} /> : <Lightbulb size={16} />}
          {loading ? "Getting logic help..." : "Get logic steps"}
        </button>
        {hints?.cached ? (
          <p className="status-message mt-3 rounded-xl px-3 py-2 text-center text-xs">
            Served from the subject-aware cache.
          </p>
        ) : null}
      </form>

      <div className="card p-5 sm:p-6">
        {loading ? (
          <HintSkeleton />
        ) : !hints ? (
          <div className="flex h-full min-h-72 flex-col items-center justify-center text-center text-slate-400">
            <BookOpen className="mb-3 text-cyan-300" />
            <p>Logic steps will appear here.</p>
          </div>
        ) : (
          <div className="space-y-6">
            <HintSection title="Logic steps" icon={<ListChecks size={16} />}>
              <ol className="space-y-3">
                {hints.logicSteps.map((step, index) => (
                  <li key={`${step.english}-${index}`} className="hint-step">
                    <div className="flex gap-3">
                      <span className="hint-step-number">{index + 1}</span>
                      <div>
                        <p className="hint-step-english">{step.english}</p>
                        <p className="hint-step-marathi mt-2">{step.marathi}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </HintSection>

            <HintSection title="Concepts you must know">
              <div className="flex flex-wrap gap-2">
                {hints.conceptsNeeded.map((concept) => (
                  <span key={concept} className="concept-chip rounded-full px-3 py-1 text-xs font-semibold">
                    {concept}
                  </span>
                ))}
              </div>
            </HintSection>

            <HintSection title="Edge cases">
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
                {hints.edgeCases.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </HintSection>
          </div>
        )}
      </div>
    </section>
  );
}

function HintSection({ title, icon, children }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 font-semibold text-white">
        {icon ? <span className="text-cyan-300">{icon}</span> : null}
        {title}
      </h3>
      {children}
    </section>
  );
}

function SubjectPicker({ value, onChange }) {
  const subjects = [
    { name: "C Programming", logo: "C", className: "c" },
    { name: "HTML & CSS", logo: "</>", className: "html" },
    { name: "JavaScript", logo: "JS", className: "js" },
  ];

  return (
    <div className="mb-5">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Subject
      </p>
      <div className="subject-grid">
        {subjects.map((subject) => (
          <button
            key={subject.name}
            type="button"
            className={`subject-card ${value === subject.name ? "active" : ""}`}
            onClick={() => onChange(subject.name)}
          >
            <span className={`subject-logo ${subject.className}`}>{subject.logo}</span>
            <span className="font-semibold">{subject.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
