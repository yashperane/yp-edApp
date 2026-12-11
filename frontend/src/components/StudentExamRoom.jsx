import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Download, History, Loader2, Lock, LogOut, Maximize2, Minimize2, Send, Timer } from "lucide-react";
import { fetchMyExamHistory, joinExamRoom, logExamViolation, submitExam } from "../api.js";
import { showCopyPasteToast } from "../copyPasteGuard.js";
import { getStoredUser, isGuestMode } from "../authStore.js";
import { useNotifications } from "../context/NotificationContext.jsx";

const DRAFT_PREFIX = "codeverify_exam_draft_";
const MAX_TAB_SWITCHES = 3;

function draftKey(roomCode) {
  const user = getStoredUser();
  const owner = user?._id || user?.rollNo || user?.email || "student";
  return `${DRAFT_PREFIX}${String(roomCode || "").toUpperCase()}_${owner}`;
}

function readDrafts(roomCode) {
  try {
    const raw = localStorage.getItem(draftKey(roomCode));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function questionTimerKey(roomCode) {
  const user = getStoredUser();
  const owner = user?._id || user?.rollNo || user?.email || "student";
  return `codeverify_exam_qtimer_${String(roomCode || "").toUpperCase()}_${owner}`;
}

function readQuestionDeadlines(roomCode) {
  try {
    const raw = localStorage.getItem(questionTimerKey(roomCode));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

// ---- Anti-neighbor shuffling -------------------------------------------
// Deterministic per-student order: seed = hash(studentId + roomCode), then a
// seeded Fisher-Yates shuffle. Same student always gets the same order on
// reload, while neighbors (different studentIds) see questions differently.
// The original questionNumber is preserved on every question object, so
// submit/grading mapping is unchanged.
function hashSeed(text) {
  let hash = 0x811c9dc5; // FNV-1a 32-bit offset basis
  const value = String(text || "");
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledQuestions(questions, seedText) {
  const items = [...(questions || [])];
  if (items.length < 2) return items;
  const random = mulberry32(hashSeed(seedText));
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// Auto-collapse the left sidebar for maximum coding width while an exam is
// active; App.jsx restores the pre-exam state when this event fires false.
function setExamSidebarCollapsed(collapsed) {
  try {
    window.dispatchEvent(new CustomEvent("codeverify-exam-sidebar", { detail: { collapsed } }));
  } catch { /* ignore — sidebar stays as-is */ }
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function StudentExamRoom({ user }) {
  const storedUser = user || getStoredUser();
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [room, setRoom] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [activeQuestionNumber, setActiveQuestionNumber] = useState(1);
  const [codes, setCodes] = useState({});
  const [joinedRoomCode, setJoinedRoomCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [copyPasteAttempts, setCopyPasteAttempts] = useState(0);
  const [screenshotAttempts, setScreenshotAttempts] = useState(0);
  const [warningOpen, setWarningOpen] = useState(false);
  const [warningKind, setWarningKind] = useState("tabSwitch");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState(null);
  const [questionDeadlines, setQuestionDeadlines] = useState({});
  const [leaving, setLeaving] = useState(false);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const { confirmDialog } = useNotifications();

  const codesRef = useRef({});
  const questionDeadlinesRef = useRef({});
  const deadlineRef = useRef(null);
  const submittedRef = useRef(false);
  const lastViolationAtRef = useRef(0);
  const suppressBlurUntilRef = useRef(0);
  const tabSwitchesRef = useRef(0);
  const advancedFromRef = useRef(null);

  useEffect(() => { codesRef.current = codes; }, [codes]);
  useEffect(() => { questionDeadlinesRef.current = questionDeadlines; }, [questionDeadlines]);

  // Collapse the sidebar as soon as the student is inside an active session;
  // restore it when the exam ends (result view), on unmount, or if they
  // navigate away mid-exam. Manual toggling stays available in between.
  const examActive = Boolean(joinedRoomCode && room && !result);
  useEffect(() => {
    setExamSidebarCollapsed(examActive);
    return () => setExamSidebarCollapsed(false);
  }, [examActive]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await fetchMyExamHistory();
      setHistory(data.submissions || []);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (storedUser?.role === "student") loadHistory();
  }, [storedUser?.role, loadHistory]);

  const submitCurrentExam = useCallback(async ({ autoSubmitted = false } = {}) => {
    const code = joinedRoomCode;
    if (!code || submittedRef.current) return;
    submittedRef.current = true;
    setWarningOpen(false);
    setSubmitting(true);
    setError("");
    const answers = questions
      .map((q) => ({
        questionNumber: q.questionNumber,
        code: String(codesRef.current[q.questionNumber] || ""),
      }));
    try {
      const data = await submitExam({ roomCode: code, answers, autoSubmitted });
      setResult(data);
      setRoom((prev) => (prev ? { ...prev, isActive: prev.isActive } : prev));
      try { localStorage.removeItem(draftKey(code)); } catch { /* ignore */ }
      try { localStorage.removeItem(questionTimerKey(code)); } catch { /* ignore */ }
      loadHistory();
    } catch (err) {
      submittedRef.current = false;
      setError(err.message || "Could not submit exam. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }, [joinedRoomCode, questions, loadHistory]);

  const logViolation = useCallback(async (type) => {
    const code = joinedRoomCode;
    if (!code || submittedRef.current) return 0;
    const now = Date.now();
    if (now - lastViolationAtRef.current < 2000) return tabSwitchesRef.current;
    lastViolationAtRef.current = now;
    try {
      const data = await logExamViolation({ roomCode: code, type });
      const nextTabSwitches = Number(data.violations?.tabSwitches) || 0;
      const nextCopyPaste = Number(data.violations?.copyPasteAttempts) || 0;
      const nextScreenshots = Number(data.violations?.screenshotAttempts) || 0;
      setTabSwitches(nextTabSwitches);
      setCopyPasteAttempts(nextCopyPaste);
      setScreenshotAttempts(nextScreenshots);
      tabSwitchesRef.current = nextTabSwitches;
      return nextTabSwitches;
    } catch {
      return tabSwitchesRef.current;
    }
  }, [joinedRoomCode]);

  async function onJoin(event) {
    event.preventDefault();
    setError("");
    setResult(null);
    const code = roomCodeInput.trim().toUpperCase();
    if (!code) { setError("Enter a room code to join."); return; }
    setJoining(true);
    try {
      const data = await joinExamRoom({ roomCode: code });
      const joinedRoom = data.room;
      const ordered = [...(joinedRoom?.questions || [])].sort((a, b) => a.questionNumber - b.questionNumber);
      const studentSeed = String(storedUser?._id || storedUser?.email || storedUser?.rollNo || "student");
      const joinedQuestions = shuffledQuestions(ordered, `${studentSeed}:${joinedRoom?.roomCode || code}`);
      const drafts = readDrafts(code);
      const initialCodes = {};
      joinedQuestions.forEach((q) => { initialCodes[q.questionNumber] = String(drafts[q.questionNumber] || ""); });
      setRoom(joinedRoom);
      setQuestions(joinedQuestions);
      setJoinedRoomCode(joinedRoom.roomCode || code);
      setCodes(initialCodes);
      codesRef.current = initialCodes;
      const savedDeadlines = readQuestionDeadlines(code);
      const initialDeadlines = {};
      joinedQuestions.forEach((q) => {
        if (Number(savedDeadlines[q.questionNumber]) > 0) initialDeadlines[q.questionNumber] = Number(savedDeadlines[q.questionNumber]);
      });
      setQuestionDeadlines(initialDeadlines);
      questionDeadlinesRef.current = initialDeadlines;
      const startedAt = data.startedAt ? new Date(data.startedAt).getTime() : Date.now();
      const durationMs = (Number(data.durationMinutes) || Number(joinedRoom.durationMinutes) || 0) * 60_000;
      deadlineRef.current = durationMs > 0 ? startedAt + durationMs : null;
      const initialTabSwitches = Number(data.submission?.violations?.tabSwitches) || 0;
      const initialCopyPaste = Number(data.submission?.violations?.copyPasteAttempts) || 0;
      const initialScreenshots = Number(data.submission?.violations?.screenshotAttempts) || 0;
      setTabSwitches(initialTabSwitches);
      setCopyPasteAttempts(initialCopyPaste);
      setScreenshotAttempts(initialScreenshots);
      tabSwitchesRef.current = initialTabSwitches;
      if (joinedQuestions.length) setActiveQuestionNumber(joinedQuestions[0].questionNumber);
      if (data.submission?.status && data.submission.status !== "in-progress") {
        setResult({ submission: data.submission, totalScore: data.submission.totalScore, maxTotalScore: data.submission.maxTotalScore, answers: data.submission.answers || [] });
      }
    } catch (err) {
      setError(err.message || "Could not join this exam room.");
    } finally {
      setJoining(false);
    }
  }

  function updateCode(questionNumber, value) {
    const deadline = Number(questionDeadlinesRef.current[questionNumber]) || 0;
    if (deadline > 0 && Date.now() >= deadline) return; // time expired — locked
    setCodes((prev) => {
      const next = { ...prev, [questionNumber]: value };
      codesRef.current = next;
      try { localStorage.setItem(draftKey(joinedRoomCode), JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }


  // Live countdown derived from the server-startedAt (survives reloads).
  useEffect(() => {
    if (!joinedRoomCode || result || !deadlineRef.current) return undefined;
    const tick = () => {
      const remaining = Math.max(0, Math.floor((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) submitCurrentExam({ autoSubmitted: true });
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [joinedRoomCode, result, submitCurrentExam]);

  // Optional per-question timer: starts the first time a timed question is
  // viewed this attempt; at 00:00 the editor locks and we auto-advance.
  // Deadlines persist in localStorage so a reload cannot reset the clock.
  useEffect(() => {
    if (!joinedRoomCode || result) return undefined;
    const active = questions.find((q) => q.questionNumber === activeQuestionNumber);
    if (!active || !(Number(active.timeLimitMinutes) > 0)) return undefined;

    const number = active.questionNumber;
    if (!Number(questionDeadlinesRef.current[number])) {
      const deadline = Date.now() + Number(active.timeLimitMinutes) * 60_000;
      const next = { ...questionDeadlinesRef.current, [number]: deadline };
      questionDeadlinesRef.current = next;
      setQuestionDeadlines(next);
      try { localStorage.setItem(questionTimerKey(joinedRoomCode), JSON.stringify(next)); } catch { /* ignore */ }
    }

    const tick = () => {
      const deadline = Number(questionDeadlinesRef.current[number]) || 0;
      if (!deadline || Date.now() < deadline) return;
      // One-shot auto-advance: moving on once is fine, but jumping away from a
      // question the student deliberately opened later (already expired) must
      // not yank them around — the locked banner explains the state instead.
      if (advancedFromRef.current === number) return;
      advancedFromRef.current = number;
      const index = questions.findIndex((q) => q.questionNumber === number);
      const nextQuestion = questions[index + 1];
      if (nextQuestion) setActiveQuestionNumber(nextQuestion.questionNumber);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [joinedRoomCode, result, questions, activeQuestionNumber]);

  // Esc smoothly exits the expanded editor — never a tab-switch violation.
  useEffect(() => {
    if (!editorExpanded) return undefined;
    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        suppressBlurUntilRef.current = Date.now() + 1500;
        setEditorExpanded(false);
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [editorExpanded]);

  // Proctoring: tab switch / window blur / screenshot-print attempts ->
  // blur screen behind modal, log violation, warn. Buffer: a 3rd tab-switch
  // strike still auto-submits.
  useEffect(() => {
    if (!joinedRoomCode || result) return undefined;

    async function flagScreenshot() {
      if (submittedRef.current) return;
      if (Date.now() < suppressBlurUntilRef.current) return;
      await logViolation("screenshot");
      setWarningKind("screenshot");
      setWarningOpen(true);
    }

    function handleSuspectEvent() {
      void (async () => {
        if (submittedRef.current) return;
        if (Date.now() < suppressBlurUntilRef.current) return;
        const nextTabSwitches = await logViolation("tabSwitch");
        if (nextTabSwitches >= MAX_TAB_SWITCHES) {
          submitCurrentExam({ autoSubmitted: true });
          return;
        }
        setWarningKind("tabSwitch");
        setWarningOpen(true);
      })();
    }

    function isScreenshotKey(event) {
      const key = String(event.key || "").toLowerCase();
      return key === "printscreen" || key === "prtsc" || (event.ctrlKey && key === "p") || (event.metaKey && key === "p");
    }

    function onKeyDown(event) {
      if (Date.now() < suppressBlurUntilRef.current) return;
      if (isScreenshotKey(event)) {
        event.preventDefault();
        void flagScreenshot();
      }
    }

    function onVisibilityChangeWrapped() {
      if (document.visibilityState === "hidden") handleSuspectEvent();
    }
    function onBlurWrapped() { handleSuspectEvent(); }

    document.addEventListener("visibilitychange", onVisibilityChangeWrapped);
    window.addEventListener("blur", onBlurWrapped);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChangeWrapped);
      window.removeEventListener("blur", onBlurWrapped);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [joinedRoomCode, result, logViolation, submitCurrentExam]);

  async function onBlockedClipboard(kind) {
    showCopyPasteToast();
    await logViolation("copyPaste");
  }

  function acknowledgeWarning() {
    suppressBlurUntilRef.current = Date.now() + 1500;
    setWarningOpen(false);
  }

  const activeIndex = questions.findIndex((q) => q.questionNumber === activeQuestionNumber);
  const activeQuestion = activeIndex >= 0 ? questions[activeIndex] : questions[0];
  const activeCode = activeQuestion ? String(codes[activeQuestion.questionNumber] || "") : "";
  const isHtmlRoom = room?.subject === "HTML/CSS/JS";
  const lowTime = secondsLeft <= 60 && joinedRoomCode && !result;

  const activeTimeLimitMinutes = Number(activeQuestion?.timeLimitMinutes) || 0;
  const activeQuestionDeadline = activeQuestion ? Number(questionDeadlines[activeQuestion.questionNumber]) || 0 : 0;
  const activeQuestionSecondsLeft = activeTimeLimitMinutes > 0 && activeQuestionDeadline > 0
    ? Math.max(0, Math.ceil((activeQuestionDeadline - Date.now()) / 1000))
    : null;
  const activeQuestionLocked = activeTimeLimitMinutes > 0 && activeQuestionDeadline > 0 && activeQuestionSecondsLeft === 0;
  const activeQuestionLowTime = activeQuestionSecondsLeft !== null && activeQuestionSecondsLeft <= 20 && activeQuestionSecondsLeft > 0;

  async function onLeaveExam() {
    const ok = await confirmDialog({
      title: "Leave this exam?",
      message: "Leave this exam now? Your current answers will be submitted as-is and this attempt will end.",
      confirmText: "Leave & Submit",
      variant: "destructive",
    });
    if (ok) {
      setLeaving(true);
      try {
        await submitCurrentExam({ autoSubmitted: true });
      } finally {
        setLeaving(false);
      }
    }
  }

  async function onSubmitExam() {
    const ok = await confirmDialog({
      title: "Submit this exam?",
      message: "Submit this exam now? Submitted answers cannot be changed.",
      confirmText: "Submit Exam",
      variant: "primary",
    });
    if (ok) submitCurrentExam({ autoSubmitted: false });
  }

  function goToOffset(delta) {
    const currentIndex = questions.findIndex((q) => q.questionNumber === activeQuestion?.questionNumber);
    if (currentIndex < 0) return;
    const nextIndex = Math.min(questions.length - 1, Math.max(0, currentIndex + delta));
    if (questions[nextIndex]) setActiveQuestionNumber(questions[nextIndex].questionNumber);
  }

  if (!storedUser) {
    // Guests / logged-out visitors: live rooms need a linked student identity
    // for scoring + the proctoring report, so gate entry behind auth.
    const inGuestMode = isGuestMode();
    return (
      <section className="card mx-auto max-w-md p-6 text-center" aria-label="Authentication required">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-900 text-white" aria-hidden="true">
          <Lock size={18} />
        </span>
        <h2 className="mt-3 text-lg font-semibold text-zinc-900">Authentication Required for Live Exam Rooms</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Please log in or create a student account so your exam score and proctoring report are linked to your roll number.
        </p>
        <Link
          to="/auth"
          className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-zinc-800 hover:text-white"
        >
          Log In / Sign Up
        </Link>
        {inGuestMode ? (
          <p className="mt-3 text-xs text-zinc-500">You are browsing as a guest — Hint Tutor, Verify My Code and About Us remain open.</p>
        ) : null}
      </section>
    );
  }

  if (storedUser.role !== "student") {
    return (
      <section className="card mx-auto max-w-md p-6 text-center">
        <h2 className="text-lg font-semibold text-zinc-900">Students only</h2>
        <p className="mt-2 text-sm text-zinc-600">This exam arena is for logged-in students. Teachers manage rooms from the Teacher Dashboard.</p>
      </section>
    );
  }

  if (result) {
    return (
      <ResultSummary
        result={result}
        room={room}
        user={storedUser}
        tabSwitches={tabSwitches}
        copyPasteAttempts={copyPasteAttempts}
        screenshotAttempts={screenshotAttempts}
      />
    );
  }


  if (!joinedRoomCode || !room) {
    return (
      <section className="card mx-auto max-w-md p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-zinc-900">Join Exam Room</h2>
        <p className="mt-1 text-sm text-zinc-600">
          {storedUser.name} · Roll {storedUser.rollNo || "—"} — enter the code your teacher shared.
        </p>
        <form className="mt-5 space-y-3" onSubmit={onJoin}>
          <input
            className="input text-center font-mono uppercase tracking-widest"
            value={roomCodeInput}
            onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            placeholder="ROOM-482"
            aria-label="Exam room code"
            autoFocus
          />
          {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
          <button type="submit" className="btn-primary w-full" disabled={joining}>
            {joining ? "Joining..." : "Enter exam room"}
          </button>
        </form>
        <PastExams
          history={history}
          loading={historyLoading}
          expandedId={expandedHistoryId}
          onToggle={(id) => setExpandedHistoryId((prev) => (prev === id ? null : id))}
          onRefresh={loadHistory}
          user={storedUser}
        />
      </section>
    );
  }

  return (
    <section className="space-y-3">
      {/* Ultra-compact single-row sticky toolbar — maximum height for the
          question statement and code editor below it. */}
      <header className="sticky top-0 z-30 -mx-4 border-b border-zinc-200 bg-white px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Left: compact title + mono room badge */}
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <h2 className="max-w-[140px] truncate text-sm font-semibold text-zinc-900 sm:max-w-[220px]" title={room.title}>{room.title || room.roomCode}</h2>
            <span className="hidden shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 sm:inline-flex" aria-label={`Room code ${room.roomCode}`}>
              {room.roomCode}
            </span>
          </div>

          {/* Center: horizontally scrollable question pills */}
          <QuestionPalette
            questions={questions}
            codes={codes}
            activeQuestionNumber={activeQuestion?.questionNumber}
            onSelect={setActiveQuestionNumber}
            onPrev={() => goToOffset(-1)}
            onNext={() => goToOffset(1)}
            canPrev={activeIndex > 0}
            canNext={activeIndex >= 0 && activeIndex < questions.length - 1}
          />

          {/* Right: violation pill, timers, Leave, Submit */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              className="hidden items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[11px] font-medium text-zinc-700 md:inline-flex"
              aria-label={`${tabSwitches} tab switches, ${copyPasteAttempts} paste attempts`}
            >
              {tabSwitches} tab · {copyPasteAttempts} paste
              {screenshotAttempts ? ` · ${screenshotAttempts} shot` : ""}
            </span>
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-sm font-bold ${lowTime ? "animate-pulse border-red-200 bg-red-600 text-white" : "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800"}`} aria-label="Time remaining">
              <Clock size={13} /> {formatCountdown(secondsLeft)}
            </span>
            {activeTimeLimitMinutes > 0 ? (
              <span
                title={`Per-question time limit: ${activeTimeLimitMinutes} min for Q${activeQuestion.questionNumber}`}
                className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-sm font-bold sm:inline-flex ${activeQuestionLocked ? "border-red-200 bg-red-600 text-white" : activeQuestionLowTime ? "animate-pulse border-amber-200 bg-amber-500 text-zinc-900" : "border-amber-200 bg-amber-50 text-amber-800"}`}
                aria-label="Time remaining for this question"
              >
                <Timer size={13} /> Q{activeQuestion.questionNumber} · {formatCountdown(activeQuestionSecondsLeft ?? activeTimeLimitMinutes * 60)}
              </span>
            ) : null}
            <button
              type="button"
              className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
              disabled={submitting || leaving}
              onClick={onLeaveExam}
            >
              <LogOut size={13} /> {leaving ? "Leaving..." : "Leave"}
            </button>
            <button
              type="button"
              className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
              disabled={submitting || leaving}
              onClick={onSubmitExam}
            >
              <Send size={13} /> {submitting ? "Submitting..." : "Submit Exam"}
            </button>
          </div>
        </div>
      </header>

      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}

      {activeQuestion ? (
        <article
          className="card select-none p-5"
          onCopy={(e) => { e.preventDefault(); onBlockedClipboard("copy"); }}
          onCut={(e) => { e.preventDefault(); onBlockedClipboard("cut"); }}
          onContextMenu={(e) => { e.preventDefault(); onBlockedClipboard("context"); }}
        >
          <p className="select-none text-sm font-semibold text-zinc-900">
            Question {activeQuestion.questionNumber} · {activeQuestion.maxMarks ?? 10} marks
            {activeTimeLimitMinutes > 0 ? (
              <span className="ml-2 font-normal text-amber-800">· {activeTimeLimitMinutes} min question timer</span>
            ) : null}
          </p>
          <p className="mt-1 select-none whitespace-pre-wrap text-sm text-zinc-700">{activeQuestion.prompt}</p>
          {activeQuestionLocked ? (
            <div
              className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              role="status"
            >
              <Lock size={16} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <p>
                <span className="font-semibold">
                  Time Expired for Question {activeQuestion.questionNumber} — Editing is locked, but your saved code is preserved.
                </span>{" "}
                Switch to another question or submit your exam.
              </p>
            </div>
          ) : null}
        </article>
      ) : null}


      <div className={editorExpanded ? "fixed inset-0 z-40 flex flex-col overflow-hidden bg-white p-4" : `grid gap-4 ${isHtmlRoom ? "lg:grid-cols-2" : ""}`}>
        {editorExpanded ? (
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-zinc-900">
              Question {activeQuestion?.questionNumber} — expanded editor{" "}
              <span className="font-normal text-zinc-600">(Press Esc to return)</span>
            </p>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100"
              onClick={() => setEditorExpanded(false)}
            >
              <Minimize2 size={14} /> Exit fullscreen (Esc)
            </button>
          </div>
        ) : null}
        <div className="code-shell flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-700 px-3 py-2 text-xs text-zinc-400">
            <span>{room.subject === "HTML/CSS/JS" ? "index.html" : room.subject === "Java" ? "Main.java" : room.subject === "Python" ? "solution.py" : "solution.c"}</span>
            <span className="flex items-center gap-3">
              <span>{activeQuestionLocked ? "Locked — time expired" : "Auto-saved locally"}</span>
              {editorExpanded ? null : (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-600 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-100 transition hover:bg-zinc-800"
                  onClick={() => setEditorExpanded(true)}
                  aria-label="Expand editor to fullscreen"
                >
                  <Maximize2 size={12} /> Expand Editor (Fullscreen)
                </button>
              )}
            </span>
          </div>
          {activeQuestionLocked ? (
            <div className="flex items-start gap-2.5 border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="status">
              <Lock size={16} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              <p>
                <span className="font-semibold">
                  Time Expired for Question {activeQuestion.questionNumber} — Editing is locked, but your saved code is preserved.
                </span>{" "}
                Switch to another question or submit your exam.
              </p>
            </div>
          ) : null}
          <textarea
            className={`w-full flex-1 resize-y bg-transparent px-4 py-3 font-mono text-sm leading-relaxed text-zinc-100 outline-none disabled:cursor-not-allowed disabled:text-zinc-400 ${editorExpanded ? "h-full min-h-0" : "min-h-[460px]"}`}
            spellCheck="false"
            disabled={activeQuestionLocked}
            value={activeCode}
            onChange={(e) => activeQuestion && updateCode(activeQuestion.questionNumber, e.target.value)}
            onPaste={(e) => { e.preventDefault(); onBlockedClipboard("paste"); }}
            onCopy={(e) => { e.preventDefault(); onBlockedClipboard("copy"); }}
            onCut={(e) => { e.preventDefault(); onBlockedClipboard("cut"); }}
            onContextMenu={(e) => { e.preventDefault(); onBlockedClipboard("context"); }}
            placeholder={codePlaceholder(room.subject)}
            aria-label={`Code for question ${activeQuestion?.questionNumber || ""}`}
          />
        </div>
        {isHtmlRoom ? (
          <div className={`code-shell overflow-hidden ${editorExpanded ? "mt-4 flex min-h-0 flex-1 flex-col" : ""}`}>
            <div className="border-b border-zinc-700 px-3 py-2 text-xs text-zinc-400">Live preview</div>
            <iframe
              title="HTML/CSS/JS live preview"
              className={`w-full bg-white ${editorExpanded ? "min-h-0 flex-1" : "h-[420px]"}`}
              sandbox="allow-scripts"
              srcDoc={activeCode}
              onContextMenu={(e) => e.preventDefault()}
            />
          </div>
        ) : null}
      </div>

      <p className="text-xs text-zinc-600">
        Your typed answers auto-save on this device. Leaving this tab or pasting counts as a violation; a 3rd tab switch submits your exam automatically.
      </p>

      {warningOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-md" role="alertdialog" aria-label="Proctoring warning">
          <div className="card w-full max-w-md p-6 text-center">
            <AlertTriangle size={28} className="mx-auto text-amber-600" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-semibold text-zinc-900">
              {warningKind === "screenshot" ? "Screenshot / print attempt detected" : "Tab switch detected"}
            </h3>
            <p className="mt-2 text-sm text-zinc-700">
              {warningKind === "screenshot"
                ? `This has been logged (${screenshotAttempts} screenshot attempt${screenshotAttempts === 1 ? "" : "s"}). Question text cannot be copied, printed, or captured.`
                : `This has been logged (${tabSwitches} of ${MAX_TAB_SWITCHES}). A 3rd tab switch will auto-submit your exam.`}
            </p>
            <button type="button" className="btn-primary mt-5 w-full" onClick={acknowledgeWarning}>
              I understand — resume exam
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function codePlaceholder(subject) {
  if (subject === "HTML/CSS/JS") return "<div class=\"container\">\n  <p>Type your HTML, CSS and JS here</p>\n</div>";
  if (subject === "Python") return "# Type your Python solution here\nprint(\"Hello\")";
  if (subject === "Java") return "public class Main {\n    public static void main(String[] args) {\n        // Type your Java solution here\n    }\n}";
  return "#include <stdio.h>\nint main() {\n    /* Type your C code here */\n    return 0;\n}";
}

// AI-outage fallback marker (see POST /submit): when every answer carries
// this feedback, evaluation is pending — show a calm badge, not a 0 score.
const PENDING_EVALUATION_FEEDBACK = "Submitted successfully. AI evaluation pending.";

function isPendingEvaluation(answers) {
  const list = answers || [];
  return list.length > 0 && list.every((a) => String(a?.feedback || "").trim() === PENDING_EVALUATION_FEEDBACK);
}

function ExamReportDocument({ reportId, studentName, rollNo, teacherName, subject, roomCode, roomTitle, status, total, maxTotal, integrityLog, clean, answers }) {
  const pendingEvaluation = isPendingEvaluation(answers);
  return (
    <div id={reportId} className="bg-white p-6 text-zinc-900">
      <div className="border-b border-zinc-300 pb-3">
        <p className="text-[11px] uppercase tracking-wide text-zinc-600">CodeVerify · Exam Report Card</p>
        <h2 className="mt-1 text-lg font-bold">Live Proctored Exam Result</h2>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Student Name</dt><dd className="mt-0.5 font-semibold">{studentName || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Roll No</dt><dd className="mt-0.5 font-semibold">{rollNo || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Teacher Name</dt><dd className="mt-0.5 font-semibold">{teacherName || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Subject</dt><dd className="mt-0.5 font-semibold">{subject || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Room Code</dt><dd className="mt-0.5 font-mono font-semibold">{roomCode || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Room Title</dt><dd className="mt-0.5 font-semibold">{roomTitle || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Status</dt><dd className="mt-0.5 font-semibold">{status || "—"}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-zinc-600">Total Score</dt><dd className="mt-0.5 font-semibold">{pendingEvaluation ? "Pending AI Evaluation" : `${total} / ${maxTotal}`}</dd></div>
      </dl>
      {pendingEvaluation ? (
        <p className="mt-5 text-center">
          <span className="inline-flex rounded-full border border-amber-300 bg-amber-50 px-4 py-1.5 text-sm font-bold text-amber-800">Pending AI Evaluation</span>
          <span className="mt-2 block text-xs text-zinc-500">Your answers were submitted successfully. Scores will appear once AI evaluation is back online.</span>
        </p>
      ) : (
        <p className="mt-5 text-center text-4xl font-bold">{total} <span className="text-base font-normal text-zinc-600">/ {maxTotal}</span></p>
      )}
      <div className="mt-4 border-t border-zinc-300 pt-3">
        <p className="text-[11px] uppercase tracking-wide text-zinc-600">Proctoring Integrity Log</p>
        <span className={`mt-2 inline-flex rounded-full border px-3 py-1 text-xs font-bold ${clean ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
          Integrity: {integrityLog}
        </span>
      </div>
      <div className="mt-5 space-y-3">
        {(answers || []).map((answer) => (
          <article key={answer.questionNumber} className="border border-zinc-200 p-4">
            <p className="text-sm font-semibold">Question {answer.questionNumber} · {answer.score} mark{answer.score === 1 ? "" : "s"}</p>
            <p className="mt-1 text-sm text-zinc-600">{answer.feedback || "No feedback."}</p>
            <pre className="mt-3 overflow-auto whitespace-pre-wrap bg-zinc-50 p-3 text-xs leading-5">{answer.code || "(no code submitted)"}</pre>
          </article>
        ))}
        {!(answers || []).length ? <p className="border border-zinc-200 p-4 text-sm text-zinc-600">No graded answers returned.</p> : null}
      </div>
    </div>
  );
}

// Crisp, unclipped A4 PDF: capture the white report at 2x, then slice the
// tall canvas across as many A4 pages as needed at full width (never shrink
// to fit a single page, which made long reports tiny/illegible).
async function downloadExamReportPdf(reportId, fileName) {
  await document.fonts.ready;
  const element = document.getElementById(reportId);
  if (!element) throw new Error("Exam report card is not available yet. Please try again.");
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    windowWidth: element.scrollWidth,
  });
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 10;
  const printableWidth = pageWidth - margin * 2;
  const printableHeight = pageHeight - margin * 2;
  const scale = printableWidth / canvas.width;
  const sliceHeightPx = Math.floor(printableHeight / scale);
  const totalHeightPx = canvas.height;
  let renderedPages = 0;
  for (let y = 0; y < totalHeightPx; y += sliceHeightPx) {
    const sliceHeight = Math.min(sliceHeightPx, totalHeightPx - y);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = sliceHeight;
    const ctx = slice.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, y, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
    if (renderedPages > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/png"), "PNG", margin, margin, printableWidth, sliceHeight * scale, undefined, "FAST");
    renderedPages += 1;
  }
  pdf.save(fileName);
}

function formatIntegrityLine(violations) {
  const tabSwitches = Number(violations?.tabSwitches) || 0;
  const copyPasteAttempts = Number(violations?.copyPasteAttempts) || 0;
  const screenshotAttempts = Number(violations?.screenshotAttempts) || 0;
  const parts = [];
  if (tabSwitches > 0) parts.push(`${tabSwitches} Tab Switch${tabSwitches === 1 ? "" : "es"}`);
  if (copyPasteAttempts > 0) parts.push(`${copyPasteAttempts} Copy-Paste Attempt${copyPasteAttempts === 1 ? "" : "s"}`);
  if (screenshotAttempts > 0) parts.push(`${screenshotAttempts} Screenshot Tr${screenshotAttempts === 1 ? "y" : "ies"}`);
  return parts.length ? parts.join(", ") : "Clean (0 Alerts)";
}

function QuestionPalette({ questions, codes, activeQuestionNumber, onSelect, onPrev, onNext, canPrev, canNext }) {
  if (!questions.length) return null;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <button type="button" className="shrink-0 rounded-md p-1 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 disabled:hover:bg-transparent" onClick={onPrev} disabled={!canPrev} aria-label="Previous question">
        <ChevronLeft size={16} />
      </button>
      <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5" aria-label="Question palette">
        {questions.map((q, index) => {
          const isActive = q.questionNumber === activeQuestionNumber;
          const isAnswered = Boolean(String(codes[q.questionNumber] || "").trim());
          const stateClasses = isActive
            ? "bg-zinc-900 text-white hover:bg-zinc-800 font-semibold"
            : isAnswered
              ? "bg-emerald-50 text-emerald-700 border border-emerald-300 font-medium"
              : "bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-300";
          return (
            <button
              key={q.questionNumber}
              type="button"
              onClick={() => onSelect(q.questionNumber)}
              aria-pressed={isActive}
              aria-label={`Go to question ${index + 1} (Q${q.questionNumber})${isAnswered ? ", answered" : ""}`}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold ${stateClasses}`}
            >
              Q{index + 1}
            </button>
          );
        })}
      </nav>
      <button type="button" className="shrink-0 rounded-md p-1 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 disabled:hover:bg-transparent" onClick={onNext} disabled={!canNext} aria-label="Next question">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

function PastExams({ history, loading, expandedId, onToggle, onRefresh, user }) {
  const [downloadingId, setDownloadingId] = useState("");
  const [pdfError, setPdfError] = useState("");
  const completed = (history || []).filter((item) => item.status !== "in-progress");

  async function downloadHistoryPdf(item) {
    const reportId = `past-exam-report-${item._id}`;
    setPdfError("");
    setDownloadingId(item._id);
    try {
      await downloadExamReportPdf(reportId, `CodeVerify-Exam-${item.roomCode || "report"}.pdf`);
    } catch (err) {
      setPdfError(err.message || "Could not create the PDF.");
    } finally {
      setDownloadingId("");
    }
  }
  return (
    <section className="mt-6 border-t border-zinc-200 pt-5" aria-label="My Past Exams">
      <div className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <History size={16} className="text-zinc-900" /> My Past Exams
        </h3>
        <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={onRefresh} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      {loading ? <p className="mt-3 text-sm text-zinc-600">Loading your past exams...</p> : null}
      {!loading && !completed.length ? (
        <p className="mt-3 text-sm text-zinc-600">No completed exams yet. Join a room above to start one.</p>
      ) : null}
      <div className="mt-3 space-y-2">
        {completed.map((item) => {
          const expanded = expandedId === item._id;
          const room = item.room || {};
          return (
            <article key={item._id} className="relative rounded-xl border border-zinc-200 bg-zinc-50 p-3">
              <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => onToggle(item._id)} aria-expanded={expanded}>
                <span>
                  <span className="block text-sm font-semibold text-zinc-900">{room.title || item.roomCode}</span>
                  <span className="block text-xs text-zinc-600">
                    Teacher: {room.teacherName || "—"} · {room.subject || ""} · {(item.answers || []).length} question{(item.answers || []).length === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="text-sm font-bold text-zinc-900">{item.totalScore} <span className="text-xs font-normal text-zinc-600">/ {item.maxTotalScore}</span></span>
              </button>
              {expanded ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="btn-primary px-3 py-1.5 text-xs"
                      onClick={() => downloadHistoryPdf(item)}
                      disabled={downloadingId === item._id}
                    >
                      {downloadingId === item._id ? <Loader2 className="animate-spin" size={14} /> : <Download size={14} />}
                      {downloadingId === item._id ? "Creating PDF..." : "Download Report Card (PDF)"}
                    </button>
                    <span className="text-xs text-zinc-600">Integrity: {formatIntegrityLine(item.violations)}</span>
                  </div>
                  {pdfError && downloadingId !== item._id ? <p className="text-xs text-red-600" role="alert">{pdfError}</p> : null}
                  {(item.answers || []).map((answer) => (
                    <div key={answer.questionNumber} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                      <p className="text-xs font-semibold text-zinc-900">
                        Q{answer.questionNumber} · {answer.score} mark{answer.score === 1 ? "" : "s"}
                        {answer.feedback ? <span className="ml-2 font-normal text-zinc-600">{answer.feedback}</span> : null}
                      </p>
                      <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs leading-5 text-zinc-700">{answer.code || "(no code submitted)"}</pre>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="absolute -left-[9999px] top-0 w-[720px]" aria-hidden="true">
                <ExamReportDocument
                  reportId={`past-exam-report-${item._id}`}
                  studentName={item.studentName || user?.name || ""}
                  rollNo={item.rollNo || user?.rollNo || ""}
                  teacherName={room.teacherName || ""}
                  subject={room.subject || ""}
                  roomCode={item.roomCode || room.roomCode || ""}
                  roomTitle={room.title || item.roomCode || ""}
                  status={item.status}
                  total={item.totalScore ?? 0}
                  maxTotal={item.maxTotalScore ?? 0}
                  integrityLog={formatIntegrityLine(item.violations)}
                  clean={!(Number(item.violations?.tabSwitches) || Number(item.violations?.copyPasteAttempts) || Number(item.violations?.screenshotAttempts))}
                  answers={item.answers || []}
                />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ResultSummary({ result, room, user, tabSwitches, copyPasteAttempts, screenshotAttempts }) {
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const submission = result.submission || {};
  const reportRoom = result.room || room || {};
  const answers = result.answers || submission.answers || [];
  const total = result.totalScore ?? submission.totalScore ?? 0;
  const maxTotal = result.maxTotalScore ?? submission.maxTotalScore ?? 0;
  const finalTabSwitches = Number(result.violations?.tabSwitches ?? submission.violations?.tabSwitches ?? tabSwitches) || 0;
  const finalCopyPaste = Number(result.violations?.copyPasteAttempts ?? submission.violations?.copyPasteAttempts ?? copyPasteAttempts) || 0;
  const finalScreenshots = Number(result.violations?.screenshotAttempts ?? submission.violations?.screenshotAttempts ?? screenshotAttempts) || 0;
  const violations = { tabSwitches: finalTabSwitches, copyPasteAttempts: finalCopyPaste, screenshotAttempts: finalScreenshots };
  const integrityLog = formatIntegrityLine(violations);
  const status = result.status || submission.status || "submitted";
  const clean = finalTabSwitches === 0 && finalCopyPaste === 0 && finalScreenshots === 0;
  const pendingEvaluation = isPendingEvaluation(answers);
  const studentName = submission.studentName || user?.name || "";
  const rollNo = submission.rollNo || user?.rollNo || "";
  const roomTitle = reportRoom.title || submission.roomCode || result.roomCode || "";
  const subject = reportRoom.subject || "";
  const teacherName = reportRoom.teacherName || submission.teacherName || "";
  const roomCode = submission.roomCode || reportRoom.roomCode || result.roomCode || "";
  const reportId = `exam-report-${submission._id || roomCode || roomTitle || "result"}`;

  async function downloadExamPdf() {
    setPdfError("");
    setDownloading(true);
    try {
      await downloadExamReportPdf(reportId, `CodeVerify-Exam-${roomCode || "report"}.pdf`);
    } catch (err) {
      setPdfError(err.message || "Could not create the PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <ExamReportDocument
        reportId={reportId}
        studentName={studentName}
        rollNo={rollNo}
        teacherName={teacherName}
        subject={subject}
        roomCode={roomCode}
        roomTitle={roomTitle}
        status={status}
        total={total}
        maxTotal={maxTotal}
        integrityLog={integrityLog}
        clean={clean}
        answers={answers}
      />

      <button type="button" className="btn-primary w-full" onClick={downloadExamPdf} disabled={downloading}>
        {downloading ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
        {downloading ? "Creating PDF..." : "Download Report Card (PDF)"}
      </button>
      {pdfError ? <p className="text-sm text-red-600" role="alert">{pdfError}</p> : null}

      <div className="card p-6 text-center">
        <h2 className="text-lg font-semibold text-zinc-900">Exam submitted</h2>
        <p className="mt-1 text-sm text-zinc-600">{roomTitle} · {status}</p>
        <span className={`mx-auto mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${clean ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>Integrity: {integrityLog}</span>
        {pendingEvaluation ? (
          <p className="mt-3">
            <span className="inline-flex rounded-full border border-amber-300 bg-amber-50 px-4 py-1.5 text-sm font-bold text-amber-800">Pending AI Evaluation</span>
            <span className="mt-2 block text-sm leading-6 text-zinc-600">Your answers were submitted successfully. Scores will appear once AI evaluation is back online — no need to resubmit.</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}
