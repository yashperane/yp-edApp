import { useState } from "react";
import { CheckCircle2, Loader2, ShieldQuestion } from "lucide-react";
import { startViva, verifyAnswers } from "../api.js";
import { LAB_PROBLEMS } from "../problems.js";
import CodeEditor from "./CodeEditor.jsx";
import ReceiptModal from "./ReceiptModal.jsx";

const emptyForm = {
  studentName: "",
  rollNo: "",
  problemTitle: LAB_PROBLEMS[0],
  code: "",
};

export default function VivaChecker() {
  const [form, setForm] = useState(emptyForm);
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function onStart(event) {
    event.preventDefault();
    setError("");
    setResult(null);
    setReceipt(null);
    setLoading(true);
    try {
      const data = await startViva({
        studentName: form.studentName,
        rollNo: Number(form.rollNo),
        problemTitle: form.problemTitle,
        code: form.code,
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
      const payload = {
        sessionId: session.sessionId,
        answers: session.questions.map((q) => ({
          questionId: q.questionId,
          selectedIndex: Number(answers[q.questionId]),
        })),
      };
      const data = await verifyAnswers(payload);
      setResult(data);
      if (data.passed) {
        setReceipt(data.receipt);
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
          <h2 className="text-lg font-semibold text-white">Mode 2 · Viva & Logic Verification</h2>
        </div>
        <p className="mb-5 text-sm leading-6 text-slate-400">
          Paste the C program you wrote. CodeVerify generates 3 questions from YOUR variables and lines.
          Correct answers stay on the server. Score 3/3 to get a lab receipt.
        </p>

        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <input
            className="input"
            required
            placeholder="Full name"
            value={form.studentName}
            onChange={(e) => update("studentName", e.target.value)}
          />
          <input
            className="input"
            required
            type="number"
            min="1"
            max="60"
            placeholder="Roll no (1-60)"
            value={form.rollNo}
            onChange={(e) => update("rollNo", e.target.value)}
          />
          <select className="input" value={form.problemTitle} onChange={(e) => update("problemTitle", e.target.value)}>
            {LAB_PROBLEMS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <input
          className="input mb-4"
          placeholder="Or type exact assignment title"
          value={form.problemTitle}
          onChange={(e) => update("problemTitle", e.target.value)}
        />

        <CodeEditor value={form.code} onChange={(value) => update("code", value)} />

        {error ? <p className="mt-4 rounded-xl bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p> : null}
        {result && !result.passed ? (
          <p className="mt-4 rounded-xl bg-amber-500/15 px-3 py-2 text-sm text-amber-100">{result.message}</p>
        ) : null}

        <button className="btn-primary mt-4 w-full sm:w-auto" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
          {loading ? "Analyzing your logic... High lab traffic, please wait a few seconds" : "Generate viva from my code"}
        </button>
      </form>

      {session ? (
        <form className="card p-5 sm:p-6" onSubmit={onVerify}>
          <p className="mb-4 text-sm text-slate-400">
            Session {session.sessionId.slice(0, 8)} · expires in {session.expiresInMinutes} minutes · answer keys hidden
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
                      className="flex cursor-pointer items-start gap-3 rounded-lg bg-slate-950/50 px-3 py-2 text-sm hover:bg-slate-900"
                    >
                      <input
                        required
                        type="radio"
                        name={question.questionId}
                        value={optionIndex}
                        checked={String(answers[question.questionId]) === String(optionIndex)}
                        onChange={() => setAnswers((prev) => ({ ...prev, [question.questionId]: optionIndex }))}
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <button className="btn-primary mt-5" disabled={loading}>
            {loading ? <Loader2 className="animate-spin" size={16} /> : null}
            Submit answers for backend scoring
          </button>
        </form>
      ) : null}

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </section>
  );
}
