import { useEffect, useMemo, useRef, useState } from "react";
import { ListChecks, Loader2, Minus, Plus, ShieldQuestion } from "lucide-react";
import { startViva, verifyAnswers } from "../api.js";
import { getStoredUser } from "../authStore.js";
import { createWaterRipple } from "../uiEffects.js";
import { blockCopyPaste, blockPasteWithToast } from "../copyPasteGuard";
import CodeEditor from "./CodeEditor.jsx";
import SegmentedLanguageSelector from "./SegmentedLanguageSelector.jsx";
import ReportCard from "./ReportCard.jsx";
import { VivaSkeleton } from "./Skeleton.jsx";

const SUBJECTS = ["C Programming", "HTML & CSS", "JavaScript"];
const VIVA_TIME_LIMIT_SECONDS = 90;
const VIVA_MAX_TAB_SWITCH_ATTEMPTS = 2;
const VIVA_MAX_TOTAL_VIOLATIONS = 3;
const emptyIntegrityLog = { tabSwitchAttempts: 0, copyPasteAttempts: 0, screenshotAttempts: 0 };

function formatCountdown(totalSeconds) {
  const safeSeconds = Math.max(0, Number(totalSeconds) || 0);
  const minutes = String(Math.floor(safeSeconds / 60)).padStart(2, "0");
  const seconds = String(safeSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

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
  const [authUser, setAuthUser] = useState(() => getStoredUser());
  const lockedStudent = authUser?.role === "student" ? authUser : null;
  const [form, setForm] = useState(() =>
    lockedStudent
      ? { ...emptyForm, studentName: lockedStudent.name || "", rollNo: lockedStudent.rollNo || "" }
      : emptyForm
  );
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Anti-cheating state — active ONLY while the Viva MCQ screen is shown.
  const [integrityLog, setIntegrityLog] = useState(emptyIntegrityLog);
  const [showViolationWarning, setShowViolationWarning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(VIVA_TIME_LIMIT_SECONDS);
  const vivaBlurred = showViolationWarning;
  const integrityLogRef = useRef(emptyIntegrityLog);
  const vivaActiveRef = useRef(false);
  const vivaCancelRef = useRef(() => {});
  const lastViolationAtRef = useRef(0);

  // Keep the locked identity in sync with login/logout (no proctoring changes).
  useEffect(() => {
    function onAuthChange() {
      setAuthUser(getStoredUser());
    }
    window.addEventListener("codeverify-auth-change", onAuthChange);
    return () => window.removeEventListener("codeverify-auth-change", onAuthChange);
  }, []);

  useEffect(() => {
    if (!lockedStudent) return;
    setForm((prev) => ({
      ...prev,
      studentName: lockedStudent.name || prev.studentName,
      rollNo: lockedStudent.rollNo || prev.rollNo,
    }));
  }, [lockedStudent?.email, lockedStudent?.name, lockedStudent?.rollNo]);
  integrityLogRef.current = integrityLog;
  vivaActiveRef.current = Boolean(session) && !loading;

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

  function requestFullscreen() {
    try {
      const result = document.documentElement.requestFullscreen?.();
      if (result?.catch) result.catch(() => {});
    } catch {
      // Fullscreen unavailable/denied — viva continues without it.
    }
  }

  function exitFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    } catch {
      // ignore
    }
  }

  function cancelViva(message) {
    setSession(null);
    setAnswers({});
    setShowViolationWarning(false);
    setIntegrityLog(emptyIntegrityLog);
    integrityLogRef.current = emptyIntegrityLog;
    setSecondsLeft(VIVA_TIME_LIMIT_SECONDS);
    setError(message);
    exitFullscreen();
  }
  vivaCancelRef.current = cancelViva;

  useEffect(() => {
    if (!session) return undefined;

    function handleViolation(category) {
      // Ignore focus events while the verify request is in flight.
      if (!vivaActiveRef.current || loading) return;
      // One physical focus loss fires visibilitychange + window.blur (and a
      // PrintScreen press fires keydown + keyup) — count it only once.
      const now = Date.now();
      if (now - lastViolationAtRef.current < 2000) return;
      lastViolationAtRef.current = now;

      const nextLog = { ...integrityLogRef.current, [category]: integrityLogRef.current[category] + 1 };
      integrityLogRef.current = nextLog;
      setIntegrityLog(nextLog);

      const totalViolations =
        nextLog.tabSwitchAttempts + nextLog.copyPasteAttempts + nextLog.screenshotAttempts;

      // Auto-cancel only on repeated tab switching or too many total violations.
      if (
        nextLog.tabSwitchAttempts >= VIVA_MAX_TAB_SWITCH_ATTEMPTS ||
        totalViolations >= VIVA_MAX_TOTAL_VIOLATIONS
      ) {
        vivaCancelRef.current(
          "Viva cancelled due to repeated tab switching / focus loss. Please try again honestly."
        );
        return;
      }

      // Instant privacy blur — hide questions immediately on focus loss.
      setShowViolationWarning(true);
    }

    function onVisibilityChange() {
      // Blur stays until the student explicitly resumes via the modal.
      if (document.visibilityState === "hidden") handleViolation("tabSwitchAttempts");
    }

    function onWindowBlur() {
      handleViolation("tabSwitchAttempts");
    }

    function onWindowFocus() {
      // No-op: blur is only lifted via "I Am Sorry — Resume Viva".
    }

    function isPrintScreen(event) {
      const key = String(event.key || "").toLowerCase();
      return (
        key === "printscreen" ||
        key === "prtscr" ||
        event.code === "PrintScreen"
      );
    }

    function isPrintShortcut(event) {
      const key = String(event.key || "").toLowerCase();
      return (event.ctrlKey || event.metaKey) && key === "p";
    }

    function isPasteShortcut(event) {
      const key = String(event.key || "").toLowerCase();
      return (event.ctrlKey || event.metaKey) && key === "v";
    }

    function onKeyDown(event) {
      if (isPrintScreen(event) || isPrintShortcut(event)) {
        event.preventDefault();
        handleViolation("screenshotAttempts");
      } else if (isPasteShortcut(event)) {
        event.preventDefault();
        handleViolation("copyPasteAttempts");
      }
    }

    function onKeyUp(event) {
      if (isPrintScreen(event) || isPrintShortcut(event)) {
        event.preventDefault();
        handleViolation("screenshotAttempts");
      } else if (isPasteShortcut(event)) {
        event.preventDefault();
        handleViolation("copyPasteAttempts");
      }
    }

    function onPasteEvent(event) {
      event.preventDefault();
      handleViolation("copyPasteAttempts");
    }

    function onCopyEvent(event) {
      event.preventDefault();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focus", onWindowFocus);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("paste", onPasteEvent, true);
    document.addEventListener("copy", onCopyEvent, true);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("focus", onWindowFocus);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("paste", onPasteEvent, true);
      document.removeEventListener("copy", onCopyEvent, true);
    };
  }, [session, loading]);

  // 90-second anti-Google countdown — runs only while the viva is on screen.
  useEffect(() => {
    if (!session) return undefined;
    const deadlineAt = Date.now() + VIVA_TIME_LIMIT_SECONDS * 1000;
    setSecondsLeft(VIVA_TIME_LIMIT_SECONDS);

    const timerId = setInterval(() => {
      const remaining = Math.ceil((deadlineAt - Date.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(timerId);
        setSecondsLeft(0);
        vivaCancelRef.current(
          "Time up! Viva cancelled because the 90-second limit expired. Please try again honestly."
        );
      } else {
        setSecondsLeft(remaining);
      }
    }, 500);

    return () => clearInterval(timerId);
  }, [session]);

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
      setIntegrityLog(emptyIntegrityLog);
      integrityLogRef.current = emptyIntegrityLog;
      setShowViolationWarning(false);
      setSecondsLeft(VIVA_TIME_LIMIT_SECONDS);
      requestFullscreen();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function resumeViva() {
    setShowViolationWarning(false);
    lastViolationAtRef.current = 0;
    requestFullscreen();
  }

  function leaveAndCancelViva() {
    cancelViva("Viva cancelled by student. Please try again honestly.");
  }

  async function onVerify(event) {
    event.preventDefault();
    if (!session) return;
    setError("");
    setLoading(true);
    try {
      const attemptViolations = {
        tabSwitches: integrityLogRef.current.tabSwitchAttempts,
        copyPasteAttempts: integrityLogRef.current.copyPasteAttempts,
        screenshotAttempts: integrityLogRef.current.screenshotAttempts,
      };
      const data = await verifyAnswers({
        sessionId: session.sessionId,
        violations: attemptViolations,
        integrityLog: attemptViolations,
        answers: session.questions.map((question) => ({
          questionId: question.questionId,
          selectedIndex: Number(answers[question.questionId]),
        })),
      });
      setResult(data);
      setShowViolationWarning(false);
      const attemptIntegrityLog = { ...integrityLogRef.current };
      setIntegrityLog(emptyIntegrityLog);
      integrityLogRef.current = emptyIntegrityLog;
      setSecondsLeft(VIVA_TIME_LIMIT_SECONDS);
      exitFullscreen();
      if (data.passed) {
        // Attach the integrity log to the report prop so ReportCard renders it
        // both on-screen and inside the downloaded PDF (html2canvas snapshot).
        setReport({ ...data.receipt, integrityLog: attemptIntegrityLog });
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
    <section className="mx-auto max-w-6xl space-y-6">
      {/* Structured 2-column split: setup & progress (left) + coding
          workspace (right), inside a single form so submission is unchanged. */}
      <form className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12" onSubmit={onStart}>
        {/* Left column — Setup & Progress */}
        <div className="card space-y-4 p-5 lg:col-span-4">
          <div className="flex items-center gap-2 text-emerald-700">
            <ShieldQuestion size={18} />
            <h2 className="text-base font-semibold text-zinc-900">
              Mode 2 · Viva &amp; Assignment Verification
            </h2>
          </div>
          <p className="text-sm leading-6 text-zinc-600">
            Set up one assignment, select a question, and submit code. A pass of 4/5
            immediately updates the server-side report card.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Full name">
              <input
                className="input"
                required
                readOnly={Boolean(lockedStudent)}
                value={form.studentName}
                onChange={(event) => update("studentName", event.target.value)}
              />
            </Field>
            <Field label="Roll number">
              <input
                className="input"
                required
                readOnly={Boolean(lockedStudent)}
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
          </div>

          <div className="border-t border-zinc-200 pt-4">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-600">
              Assignment progress
            </p>
            <p className="mb-3 text-sm text-zinc-700">
              Completed: {completed.size} / {form.totalQuestions}
            </p>
            <div className="grid grid-cols-5 gap-2">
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
        </div>

        {/* Right column — Coding Workspace */}
        <div className="card space-y-4 p-5 lg:col-span-8">
          <SegmentedLanguageSelector
            options={SUBJECTS.map((name) => ({ name }))}
            value={form.subject}
            onChange={(value) => update("subject", value)}
          />

          <div className="grid gap-4 sm:grid-cols-[170px_1fr]">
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
            <Field label="Question statement">
              <textarea
                className="input min-h-16"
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
            <p className="status-message error rounded-xl px-3 py-2 text-sm" role="alert">
              {error}
            </p>
          ) : null}
          {result && !result.passed ? (
            <p className="status-message warning rounded-xl px-3 py-2 text-sm">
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
        </div>
      </form>

      {loading && !session ? <VivaSkeleton /> : null}

      {session && loading ? <VivaSkeleton /> : session ? (
        <form
          className="card relative select-none p-5 sm:p-6"
          onSubmit={onVerify}
          onCopy={blockCopyPaste}
          onCut={blockCopyPaste}
          onContextMenu={(event) => event.preventDefault()}
          onDragStart={(event) => event.preventDefault()}
        >
          <p className="mb-4 text-sm text-zinc-600">
            {session.subject} · Question {session.questionNumber} · 5 questions ·
            pass score 4/5
          </p>
          <div
            className="sticky top-0 z-20 -mx-5 mb-4 border-b border-zinc-200 bg-white/95 px-5 py-3 backdrop-blur sm:-mx-6 sm:px-6"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-zinc-600">
                Viva countdown
              </span>
              <span
                className={`font-mono text-xl font-bold ${
                  secondsLeft <= 20 ? "animate-pulse text-red-600" : "text-zinc-900"
                }`}
                style={{ fontFamily: "'JetBrains Mono', monospace" }}
              >
                {formatCountdown(secondsLeft)}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${
                  secondsLeft <= 20 ? "bg-red-600" : "bg-emerald-600"
                }`}
                style={{
                  width: `${Math.max(0, Math.min(100, (secondsLeft / VIVA_TIME_LIMIT_SECONDS) * 100))}%`,
                }}
              />
            </div>
          </div>
          <div
            className="space-y-5"
            aria-hidden={vivaBlurred || undefined}
            style={
              vivaBlurred
                ? { filter: "blur(10px)", pointerEvents: "none", userSelect: "none" }
                : { userSelect: "none" }
            }
          >
            {session.questions.map((question, index) => (
              <fieldset key={question.questionId} className="rounded-xl border border-zinc-200 bg-white p-4">
                <legend className="px-1 text-sm font-semibold text-zinc-900">
                  Q{index + 1}. {question.question}
                </legend>
                <div className="mt-3 grid gap-2">
                  {question.options.map((option, optionIndex) => (
                    <label
                      key={`${question.questionId}-${optionIndex}`}
                      className="answer-option flex items-start gap-3 rounded-xl px-3 py-3 text-sm"
                      onPaste={blockPasteWithToast}
                      onCopy={blockCopyPaste}
                      onCut={blockCopyPaste}
                      onContextMenu={(event) => event.preventDefault()}
                      onDragStart={(event) => event.preventDefault()}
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
          {showViolationWarning ? (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-zinc-950/50 p-4 backdrop-blur-sm"
              role="alertdialog"
              aria-modal="true"
              aria-label="Viva violation warning"
            >
              <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
                <p className="text-lg font-bold text-red-700">
                  Warning: Leaving the screen, copying, or taking screenshots is
                  prohibited. Switching tabs again will cancel your Viva.
                </p>
                <p className="mt-3 text-sm text-zinc-700">
                  Tab switches: {integrityLog.tabSwitchAttempts} · Copy-paste
                  attempts: {integrityLog.copyPasteAttempts} · Screenshot
                  attempts: {integrityLog.screenshotAttempts}
                </p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    className="action-button viva-action"
                    onClick={resumeViva}
                  >
                    I Am Sorry — Resume Viva
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    onClick={leaveAndCancelViva}
                  >
                    Leave &amp; Cancel Viva
                  </button>
                </div>
              </div>
            </div>
          ) : null}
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
      <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-zinc-600">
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
