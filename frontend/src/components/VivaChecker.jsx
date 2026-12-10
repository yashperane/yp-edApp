import { useMemo, useState } from "react";
import { ListChecks, Loader2, Minus, Plus, ShieldQuestion } from "lucide-react";
import { startViva, verifyAnswers } from "../api.js";
import { createWaterRipple } from "../uiEffects.js";
import CodeEditor from "./CodeEditor.jsx";
import ReportCard from "./ReportCard.jsx";
import { VivaSkeleton } from "./Skeleton.jsx";

const SUBJECTS = ["C Programming", "HTML & CSS", "JavaScript"];

const emptyForm = {
  subject: SUBJECTS[0],
  studentName: "",
  rollNo: "",
  assignmentTitle: "",
  totalQuestions: 10,
  questionNumber: 1,
  questionStatement: "",
  code: "",
};

export default function VivaChecker() {
  const [form, setForm] = useState(emptyForm);
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const completed = useMemo(
    () =>
      new Set(
        (report?.completedQuestions || []).map((item) => item.questionNumber)
      ),
    [report]
  );
  const totalQuestions = Math.max(1, Number(form.totalQuestions) || 1);

  function update(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "totalQuestions") {
        next.totalQuestions = value;
        const total = Number(value);
        if (Number.isInteger(total) && total > 0) {
          next.questionNumber = Math.min(next.questionNumber, total);
        }
      }
      return next;
    });
  }

  async function onStart(event) {
    event.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const data = await startViva({
        ...form,
        totalQuestions: Number(form.totalQuestions),
        questionNumber: Number(form.questionNumber),
      });
      setSession(data);
      setAnswers({});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function onVerify(event) {
    event.preventDefault();
    if (!session) return;
    setError("");
    setLoading(true);
    try {
      const data = await verifyAnswers({
        sessionId: session.sessionId,
        answers: session.questions.map((question) => ({
          questionId: question.questionId,
          selectedIndex: Number(answers[question.questionId]),
        })),
      });
      setResult(data);
      if (data.passed) {
        setReport(data.receipt);
        setSession(null);
      } else {
        setSession(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-6">
      <form className="card p-5 sm:p-6" onSubmit={onStart}>
        <div className="mb-4 flex items-center gap-2 text-emerald-300">
          <ShieldQuestion size={18} />
          <h2 className="text-lg font-semibold text-white">
            Mode 2 · Viva & Assignment Verification
          </h2>
        </div>
        <p className="mb-5 text-sm leading-6 text-slate-400">
          Set up one assignment, select a question, and submit code. A pass of 4/5
          immediately updates the server-side report card.
        </p>

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <SubjectPicker value={form.subject} onChange={(value) => update("subject", value)} />
          </div>
          <Field label="Full name">
            <input
              className="input"
              required
              value={form.studentName}
              onChange={(event) => update("studentName", event.target.value)}
            />
          </Field>
          <Field label="Roll number">
            <input
              className="input"
              required
              value={form.rollNo}
              onChange={(event) => update("rollNo", event.target.value)}
            />
          </Field>
          <Field label="Assignment title">
            <input
              className="input"
              required
              placeholder="Assignment 1"
              value={form.assignmentTitle}
              onChange={(event) => update("assignmentTitle", event.target.value)}
            />
          </Field>
          <Field label="Total questions">
            <QuestionCountControl
              value={form.totalQuestions}
              onChange={(value) => update("totalQuestions", value)}
            />
          </Field>
          <Field label="Question number">
            <select
              className="input"
              value={form.questionNumber}
              onChange={(event) => update("questionNumber", Number(event.target.value))}
            >
              {Array.from({ length: totalQuestions }, (_, index) => index + 1).map(
                (number) => (
                  <option key={number} value={number}>Question {number}</option>
                )
              )}
            </select>
          </Field>
        </div>

        <div className="mb-5 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Assignment progress
            </p>
            <p className="mb-3 text-sm text-slate-300">
              Completed: {completed.size} / {form.totalQuestions}
            </p>
            <div className="tracker-grid">
              {Array.from({ length: totalQuestions }, (_, index) => index + 1).map(
                (number) => (
                  <button
                    key={number}
                    type="button"
                    className={`tracker-box ${completed.has(number) ? "completed" : ""} ${
                      form.questionNumber === number ? "selected" : ""
                    }`}
                    onClick={() => update("questionNumber", number)}
                  >
                    <span className="block text-base">{number}</span>
                    <span className="mt-1 block text-[10px] uppercase tracking-wide">
                      {completed.has(number) ? "Verified" : "Pending"}
                    </span>
                  </button>
                )
              )}
            </div>
          </div>

          <Field label="Question statement">
            <textarea
              className="input min-h-28"
              required
              placeholder="Enter the exact question statement..."
              value={form.questionStatement}
              onChange={(event) => update("questionStatement", event.target.value)}
            />
          </Field>
        </div>

        <CodeEditor
          subject={form.subject}
          value={form.code}
          onChange={(value) => update("code", value)}
        />

        {error ? (
          <p className="status-message error mt-4 rounded-xl px-3 py-2 text-sm" role="alert">
            {error}
          </p>
        ) : null}
        {result && !result.passed ? (
          <p className="status-message warning mt-4 rounded-xl px-3 py-2 text-sm">
            {result.message}
          </p>
        ) : null}

        <div className="action-row">
          <button
            className={`action-button viva-action full-action ${loading ? "loading" : ""}`}
            disabled={loading}
            onPointerDown={createWaterRipple}
          >
            {loading ? <Loader2 className="animate-spin" size={16} /> : <ListChecks size={16} />}
            {loading ? "Generating 5 code-specific questions..." : "Generate 5-question viva"}
          </button>
        </div>
      </form>

      {loading && !session ? <VivaSkeleton /> : null}

      {session && loading ? <VivaSkeleton /> : session ? (
        <form className="card p-5 sm:p-6" onSubmit={onVerify}>
          <p className="mb-4 text-sm text-slate-400">
            {session.subject} · Question {session.questionNumber} · 5 questions ·
            pass score 4/5
          </p>
          <div className="space-y-5">
            {session.questions.map((question, index) => (
              <fieldset key={question.questionId} className="rounded-xl border border-white/10 p-4">
                <legend className="px-1 text-sm font-semibold text-white">
                  Q{index + 1}. {question.question}
                </legend>
                <div className="mt-3 grid gap-2">
                  {question.options.map((option, optionIndex) => (
                    <label
                      key={`${question.questionId}-${optionIndex}`}
                      className="answer-option flex items-start gap-3 rounded-xl px-3 py-3 text-sm"
                    >
                      <input
                        required
                        type="radio"
                        name={question.questionId}
                        value={optionIndex}
                        checked={String(answers[question.questionId]) === String(optionIndex)}
                        onChange={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [question.questionId]: optionIndex,
                          }))
                        }
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <div className="action-row submit-row mt-5">
            <button
              className={`action-button viva-action full-action ${loading ? "loading" : ""}`}
              disabled={loading}
              onPointerDown={createWaterRipple}
            >
              {loading ? <Loader2 className="animate-spin" size={16} /> : null}
              Submit answers
            </button>
          </div>
        </form>
      ) : null}

      {report ? (
        <div className="card p-5 sm:p-6">
          <ReportCard report={report} />
        </div>
      ) : null}
    </section>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </span>
      {children}
    </label>
  );
}

function QuestionCountControl({ value, onChange }) {
  const numericValue = Math.max(1, Number(value) || 1);

  function setCount(nextValue) {
    const clamped = Math.min(100, Math.max(1, Number(nextValue) || 1));
    onChange(String(clamped));
  }

  return (
    <div className="question-count-control">
      <button type="button" aria-label="Decrease total questions" onClick={() => setCount(numericValue - 1)}>
        <Minus size={16} />
      </button>
      <input
        aria-label="Total questions"
        inputMode="numeric"
        pattern="[0-9]*"
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (next === "" || /^\d+$/.test(next)) onChange(next);
        }}
        onBlur={() => setCount(value)}
      />
      <button type="button" aria-label="Increase total questions" onClick={() => setCount(numericValue + 1)}>
        <Plus size={16} />
      </button>
    </div>
  );
}

function SubjectPicker({ value, onChange }) {
  const subjects = [
    { name: "C Programming", logo: "C", className: "c", note: "Logic & pointers" },
    { name: "HTML & CSS", logo: "</>", className: "html", note: "Structure & style" },
    { name: "JavaScript", logo: "JS", className: "js", note: "Events & behavior" },
  ];

  return (
    <div>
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
            <span>
              <span className="block font-semibold">{subject.name}</span>
              <span className="mt-0.5 block text-xs opacity-70">{subject.note}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
