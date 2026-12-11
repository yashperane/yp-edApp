import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Eye, ListOrdered, MonitorPlay, Plus, Power, RotateCcw, Trash2, Upload, Users, X } from "lucide-react";
import mammoth from "mammoth";
import { createExamRoom, fetchExamSubmissions, fetchMyExamRooms, resetExamAttempt, toggleExamRoom, updateExamQuestions } from "../api.js";
import { useNotifications } from "../context/NotificationContext.jsx";

const SUBJECTS = ["HTML/CSS/JS", "C Programming", "Python", "Java"];
const DURATION_PRESETS = [15, 30, 45, 60];
const SUBJECT_PILLS = [
  { name: "HTML/CSS/JS", logo: "</>", className: "html" },
  { name: "C Programming", logo: "C", className: "c" },
  { name: "Python", logo: "Py", className: "python" },
  { name: "Java", logo: "Ja", className: "java" },
];

// --- Client-side question importer (.txt / .docx) ---------------------------
// Detects numbered prefixes such as "1.", "1)", "Q1.", "Q1:", "Question 1:";
// any other non-empty line continues the current question (or starts a new
// one when no numbered prefix has been seen yet, e.g. plain line-per-question
// files). Leading numbering is stripped; blank lines are ignored.
const QUESTION_PREFIX_RE =
  /^(?:(?:question|q)\s*\d+\s*(?:[:.)\-–—]\s*)?|(?:question|q)\b\s*[:.)\-–—]\s*|\d+\s*(?:[.):]\s*|\s+[-–—]\s+))/i;

function splitImportedQuestions(text) {
  const questions = [];
  let sawNumbered = false;
  String(text || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const match = line.match(QUESTION_PREFIX_RE);
      if (match) {
        // New numbered question — push previous, start with the stripped text.
        sawNumbered = true;
        questions.push(line.slice(match[0].length).trim());
      } else if (sawNumbered && questions.length) {
        // Numbered mode: an unnumbered line wraps/continues the current question.
        const lastIndex = questions.length - 1;
        questions[lastIndex] = questions[lastIndex] ? `${questions[lastIndex]} ${line}` : line;
      } else {
        // Unnumbered mode (no prefix seen yet): each non-empty line is its own
        // question — the plain line-per-question fallback.
        questions.push(line);
      }
    });
  return questions.map((q) => q.trim()).filter(Boolean);
}

async function readImportedQuestions(file) {
  const isDocx = /\.docx$/i.test(file.name || "");
  let text;
  if (isDocx) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    text = result.value || "";
  } else {
    text = await file.text();
  }
  return splitImportedQuestions(text);
}

// Hidden file input + "Import (.txt / .docx)" trigger button. Reads the file
// fully client-side, calls onImport(prompts[]), and confirms via toast.
function ImportQuestionsButton({ onImport, disabled = false }) {
  const inputRef = useRef(null);
  const { showToast } = useNotifications();

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow re-selecting the same file later
    if (!file) return;
    try {
      const prompts = await readImportedQuestions(file);
      if (!prompts.length) {
        showToast("No questions found in that file.", "warning");
        return;
      }
      onImport(prompts);
      showToast(`Imported ${prompts.length} questions successfully!`, "success");
    } catch (err) {
      showToast(err.message || "Could not import questions from that file.", "error");
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".txt,.docx"
        className="hidden"
        aria-label="Import questions from a .txt or .docx file"
        onChange={handleFile}
      />
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={14} /> Import (.txt / .docx)
      </button>
    </>
  );
}

export default function TeacherExamDashboard({ user }) {
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("C Programming");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [questions, setQuestions] = useState([
    { prompt: "", maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: "" },
    { prompt: "", maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: "" },
  ]);
  const [creating, setCreating] = useState(false);
  const [selectedRoomCode, setSelectedRoomCode] = useState("");
  const [submissions, setSubmissions] = useState([]);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [lastPolledAt, setLastPolledAt] = useState(null);
  const [inspecting, setInspecting] = useState(null);
  const [togglingCode, setTogglingCode] = useState("");
  const [copiedCode, setCopiedCode] = useState("");
  const [questionsOpen, setQuestionsOpen] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [roomFilter, setRoomFilter] = useState("active");
  const [resettingId, setResettingId] = useState("");
  const [editingRoom, setEditingRoom] = useState(null);
  const copyTimerRef = useRef(null);
  const { showToast, confirmDialog } = useNotifications();

  const loadRooms = useCallback(async () => {
    setLoadingRooms(true);
    setError("");
    try {
      const data = await fetchMyExamRooms();
      setRooms(data.rooms || []);
    } catch (err) {
      setError(err.message || "Could not load exam rooms.");
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const loadSubmissions = useCallback(async (roomCode, { silent = false } = {}) => {
    if (!roomCode) return;
    if (!silent) setMonitorLoading(true);
    try {
      const data = await fetchExamSubmissions(roomCode);
      setSubmissions(data.submissions || []);
      setRooms((prev) =>
        prev.map((room) => (room.roomCode === data.room.roomCode ? data.room : room))
      );
      setLastPolledAt(new Date());
    } catch (err) {
      if (!silent) setError(err.message || "Could not load live monitor.");
    } finally {
      if (!silent) setMonitorLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRoomCode) return undefined;
    loadSubmissions(selectedRoomCode);
    const timer = setInterval(() => loadSubmissions(selectedRoomCode, { silent: true }), 15000);
    return () => clearInterval(timer);
  }, [selectedRoomCode, loadSubmissions]);

  function updateQuestion(index, field, value) {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, [field]: value } : q)));
  }

  async function onCreate(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const cleanedQuestions = questions
      .map((q, index) => ({
        questionNumber: index + 1,
        prompt: String(q.prompt || "").trim(),
        maxMarks: Math.max(1, Number(q.maxMarks) || 10),
        timeLimitMinutes:
          q.timeLimitEnabled && Number(q.timeLimitMinutes) > 0 ? Number(q.timeLimitMinutes) : null,
      }))
      .filter((q) => q.prompt);
    if (!cleanedQuestions.length) {
      setError("Add at least one question prompt.");
      return;
    }
    setCreating(true);
    try {
      const data = await createExamRoom({
        title: title.trim(),
        subject,
        durationMinutes: Number(durationMinutes),
        questions: cleanedQuestions,
      });
      setNotice(`Room ${data.room.roomCode} created. Share this code with students.`);
      setTitle("");
      setQuestions([
        { prompt: "", maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: "" },
        { prompt: "", maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: "" },
      ]);
      setSelectedRoomCode(data.room.roomCode);
      setIsCreateOpen(false);
      setRoomFilter("active");
      await loadRooms();
    } catch (err) {
      setError(err.message || "Could not create exam room.");
    } finally {
      setCreating(false);
    }
  }

  async function onToggle(room) {
    if (room.isActive) {
      const ok = await confirmDialog({
        title: "End this exam room?",
        message: `End room ${room.roomCode}? Students will no longer be able to join, and in-progress attempts will be closed.`,
        confirmText: "End Room",
        variant: "destructive",
      });
      if (!ok) return;
    }
    setError("");
    setNotice("");
    setTogglingCode(room.roomCode);
    try {
      const data = await toggleExamRoom(room.roomCode, {});
      setRooms((prev) => prev.map((item) => (item.roomCode === room.roomCode ? data.room : item)));
      setNotice(`Room ${room.roomCode} is now ${data.room.isActive ? "Active" : "Ended"}.`);
      showToast(`Room ${room.roomCode} is now ${data.room.isActive ? "Active" : "Ended"}.`, data.room.isActive ? "success" : "warning");
    } catch (err) {
      setError(err.message || "Could not change room status.");
      showToast(err.message || "Could not change room status.", "error");
    } finally {
      setTogglingCode("");
    }
  }

  async function onCopy(roomCode) {
    try {
      await navigator.clipboard.writeText(roomCode);
    } catch {
      /* clipboard unavailable — still show the confirmation badge below */
    }
    setCopiedCode(roomCode);
    setNotice(`Copied ${roomCode} to clipboard!`);
    showToast(`Copied ${roomCode} to clipboard!`, "success");
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedCode(""), 3000);
  }

  async function onResetAttempt(submission) {
    const ok = await confirmDialog({
      title: "Reset student attempt?",
      message: `Allow ${submission.studentName} (Roll ${submission.rollNo}) a fresh attempt? Their graded answers and violations will be cleared.`,
      confirmText: "Reset Attempt",
      variant: "destructive",
    });
    if (!ok) return;
    setError("");
    setNotice("");
    setResettingId(submission.studentId);
    try {
      await resetExamAttempt(selectedRoomCode, submission.studentId);
      setNotice(`Re-attempt unlocked for ${submission.studentName}.`);
      showToast(`Re-attempt unlocked for ${submission.studentName}.`, "success");
      await loadSubmissions(selectedRoomCode, { silent: true });
    } catch (err) {
      setError(err.message || "Could not reset this attempt.");
      showToast(err.message || "Could not reset this attempt.", "error");
    } finally {
      setResettingId("");
    }
  }

  const selectedRoom = rooms.find((room) => room.roomCode === selectedRoomCode) || null;

  const toggleMonitor = (roomCode) =>
    setSelectedRoomCode((prev) => (prev === roomCode ? "" : roomCode));

  // Live monitor rendered inline directly beneath the selected room card, so
  // the teacher never scrolls past every other room to see live submissions.
  const renderMonitorPanel = () => (
    <section className="card p-4" aria-label={`Live monitor for ${selectedRoomCode}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-900">Live Proctor Monitor · {selectedRoomCode}</h3>
        <p className="text-xs text-zinc-600">
          {monitorLoading ? "Refreshing..." : lastPolledAt ? `Updated ${lastPolledAt.toLocaleTimeString()} · polls every 15s` : ""}
        </p>
      </div>
      <ActiveRoomRoster submissions={submissions} />
      <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50">
        <button
          type="button"
          className="flex w-full items-center justify-between px-4 py-2.5 text-left"
          onClick={() => setQuestionsOpen((prev) => !prev)}
          aria-expanded={questionsOpen}
        >
          <span className="text-sm font-semibold text-zinc-900">
            Room questions ({selectedRoom?.questions?.length || 0})
            {selectedRoom ? <span className="ml-2 font-normal text-zinc-600">{selectedRoom.title} · {selectedRoom.subject}</span> : null}
          </span>
          <ChevronDown size={16} className={`text-zinc-700 transition-transform ${questionsOpen ? "rotate-180" : ""}`} />
        </button>
        {questionsOpen ? (
          <ol className="space-y-2 px-4 pb-3">
            {(selectedRoom?.questions || []).map((question) => (
              <li key={question.questionNumber} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                <p className="text-xs font-semibold text-zinc-900">
                  Q{question.questionNumber} · {question.maxMarks ?? 10} marks
                  {Number(question.timeLimitMinutes) > 0 ? (
                    <span className="ml-2 font-normal text-amber-800">· {question.timeLimitMinutes} min time limit</span>
                  ) : null}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-700">{question.prompt}</p>
              </li>
            ))}
            {!selectedRoom?.questions?.length ? <li className="text-sm text-zinc-600">No questions in this room.</li> : null}
          </ol>
        ) : null}
      </div>
      <MonitorTable submissions={submissions} onInspect={setInspecting} onReset={onResetAttempt} resettingId={resettingId} />
    </section>
  );

  const renderRoomCard = (room) => {
    const isSelected = selectedRoomCode === room.roomCode;
    const actionClass = "btn-secondary px-2.5 py-1.5 text-xs";
    return (
      <div key={room._id} className="space-y-2">
        <article className="card flex flex-col gap-2 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate text-sm font-semibold text-zinc-900">{room.title}</h3>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${room.isActive ? "bg-emerald-500/15 text-emerald-700" : "bg-rose-500/15 text-red-700"}`}>
              {room.isActive ? (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
              ) : null}
              {room.isActive ? "Active" : "Ended"}
            </span>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-zinc-900 hover:underline"
              onClick={() => toggleMonitor(room.roomCode)}
              aria-label={isSelected ? `Close live monitor for room ${room.roomCode}` : `Open live monitor for room ${room.roomCode}`}
              aria-expanded={isSelected}
            >
              {room.roomCode}
            </button>
            {isSelected ? (
              <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-800">Monitoring</span>
            ) : null}
            <span className="text-xs text-zinc-600">{room.subject} · {room.durationMinutes} min · {room.questions?.length || 0} questions</span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button type="button" className={actionClass} onClick={() => onCopy(room.roomCode)}>
              <Copy size={13} /> {copiedCode === room.roomCode ? "Copied!" : "Copy"}
            </button>
            {copiedCode === room.roomCode ? (
              <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700" role="status">
                Copied {room.roomCode}!
              </span>
            ) : null}
            <button
              type="button"
              className={actionClass}
              onClick={() => toggleMonitor(room.roomCode)}
              aria-pressed={isSelected}
            >
              <Eye size={13} /> {isSelected ? "Close monitor" : "Live Monitor"}
            </button>
            <button type="button" className={actionClass} onClick={() => setEditingRoom(room)}>
              <ListOrdered size={13} /> Edit
            </button>
            <button type="button" className={actionClass} onClick={() => onToggle(room)} disabled={togglingCode === room.roomCode}>
              <Power size={13} /> {togglingCode === room.roomCode ? "Updating..." : room.isActive ? "End" : "Activate"}
            </button>
          </div>
        </article>
        {isSelected ? renderMonitorPanel() : null}
      </div>
    );
  };

  const activeRooms = rooms.filter((room) => room.isActive);
  const pastRooms = rooms.filter((room) => !room.isActive);
  const visibleRooms =
    roomFilter === "ended" ? pastRooms : roomFilter === "all" ? rooms : activeRooms;
  const filterTabs = [
    { key: "active", label: "Active Rooms", count: activeRooms.length },
    { key: "ended", label: "Ended Rooms", count: pastRooms.length },
    { key: "all", label: "All Rooms", count: rooms.length },
  ];

  async function onSaveEditedQuestions(room, cleanedQuestions) {
    setError("");
    setNotice("");
    try {
      const data = await updateExamQuestions(room.roomCode, cleanedQuestions);
      setRooms((prev) => prev.map((item) => (item.roomCode === room.roomCode ? data.room : item)));
      setEditingRoom(null);
      setNotice(`Questions updated for room ${room.roomCode}.`);
      if (selectedRoomCode === room.roomCode) await loadSubmissions(room.roomCode, { silent: true });
    } catch (err) {
      setError(err.message || "Could not update exam questions.");
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MonitorPlay size={18} className="text-zinc-900" />
          <h2 className="text-lg font-semibold text-zinc-900">Exam Rooms</h2>
          <span className="text-sm text-zinc-600">
            {user?.name ? `${user.name} · ` : ""}create, share, and proctor live exams
          </span>
        </div>
        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-800"
          onClick={() => setIsCreateOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={isCreateOpen}
        >
          <Plus size={16} /> Create Exam Room
        </button>
      </div>

      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      {notice ? <p className="text-sm text-emerald-700" role="status">{notice}</p> : null}

      {isCreateOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsCreateOpen(false);
          }}
        >
          <form
            className="card max-h-[90vh] w-full max-w-3xl space-y-4 overflow-auto p-5 sm:p-6"
            onSubmit={onCreate}
            role="dialog"
            aria-modal="true"
            aria-label="Create exam room"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-zinc-900">Create Exam Room</h3>
              <button type="button" className="btn-secondary" onClick={() => setIsCreateOpen(false)} aria-label="Close create exam room">
                <X size={16} />
              </button>
            </div>
            {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block md:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600">Title</span>
            <input className="input h-10" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Unit Test 1" required />
          </label>
          <div>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600">Subject</span>
            <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-100 p-1.5" role="radiogroup" aria-label="Subject">
              {SUBJECT_PILLS.map((option) => {
                const active = subject === option.name;
                return (
                  <button
                    key={option.name}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSubject(option.name)}
                    className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-zinc-900 font-semibold text-white shadow-sm hover:bg-zinc-800 hover:text-white"
                        : "text-zinc-700 hover:bg-white/70 hover:text-zinc-900"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-0.5 font-mono text-[9px] font-bold ${
                        active ? "bg-white text-zinc-900" : "bg-zinc-900 text-white"
                      }`}
                    >
                      {option.logo}
                    </span>
                    {option.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600">Duration (mins)</span>
            <div className="flex min-h-10 flex-wrap items-center gap-1">
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`duration-preset shrink-0 ${Number(durationMinutes) === preset ? "active" : ""}`}
                  aria-pressed={Number(durationMinutes) === preset}
                  onClick={() => setDurationMinutes(preset)}
                >
                  {preset}m
                </button>
              ))}
              <input
                className="input h-9 w-16 shrink-0 px-2 py-1 text-center"
                type="number"
                min="1"
                max="600"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                aria-label="Custom duration in minutes"
                required
              />
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {questions.map((question, index) => (
            <div key={index} className="space-y-2 rounded-xl border border-zinc-200 p-3.5">
              <div className="grid gap-2 sm:grid-cols-[1fr_110px_auto]">
                <input
                  className="input"
                  value={question.prompt}
                  onChange={(e) => updateQuestion(index, "prompt", e.target.value)}
                  placeholder={`Question ${index + 1} prompt`}
                />
                <input
                  className="input"
                  type="number"
                  min="1"
                  value={question.maxMarks}
                  onChange={(e) => updateQuestion(index, "maxMarks", e.target.value)}
                  aria-label={`Question ${index + 1} max marks`}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== index))}
                  disabled={questions.length <= 1}
                  aria-label={`Remove question ${index + 1}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-700">
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(question.timeLimitEnabled)}
                  aria-label={`Enable time limit for question ${index + 1}`}
                  className={`timer-switch ${question.timeLimitEnabled ? "on" : ""}`}
                  onClick={() => updateQuestion(index, "timeLimitEnabled", !question.timeLimitEnabled)}
                />
                <span>Per-question timer (optional)</span>
                {question.timeLimitEnabled ? (
                  <>
                    <input
                      className="input w-24 px-2 py-1"
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={question.timeLimitMinutes}
                      onChange={(e) => updateQuestion(index, "timeLimitMinutes", e.target.value)}
                      placeholder="e.g. 3"
                      aria-label={`Question ${index + 1} time limit in minutes`}
                    />
                    <span className="text-zinc-500">minutes</span>
                  </>
                ) : (
                  <span className="text-zinc-500">Off — no per-question timer</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => setQuestions((prev) => [...prev, { prompt: "", maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: "" }])}>
            <Plus size={14} /> Add question
          </button>
          <ImportQuestionsButton
            disabled={creating}
            onImport={(prompts) =>
              setQuestions((prev) => [
                ...prev,
                ...prompts.map((prompt) => ({ prompt, maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: null })),
              ])
            }
          />
          <button type="submit" className="btn-primary" disabled={creating}>
            {creating ? "Creating room..." : "Create exam room"}
          </button>
          <button type="button" className="btn-secondary" onClick={() => setIsCreateOpen(false)}>
            Cancel
          </button>
        </div>
          </form>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter exam rooms">
        {filterTabs.map((tab) => {
          const active = roomFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRoomFilter(tab.key)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-zinc-900 font-semibold text-white shadow-sm hover:bg-zinc-800 hover:text-white"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      <div>
        {loadingRooms ? <p className="text-sm text-zinc-600">Loading your exam rooms...</p> : null}
        {!loadingRooms && !rooms.length ? (
          <p className="card p-5 text-sm text-zinc-600">No exam rooms yet. Click “Create Exam Room” to make your first room.</p>
        ) : null}
        {!loadingRooms && rooms.length && !visibleRooms.length ? (
          <p className="card p-5 text-sm text-zinc-600">
            {roomFilter === "ended"
              ? "No ended rooms yet."
              : "No active rooms right now. Create a room or activate one from All Rooms."}
          </p>
        ) : null}
        {visibleRooms.length ? (
          <div className="space-y-3">{visibleRooms.map((room) => renderRoomCard(room))}</div>
        ) : null}
      </div>

      {inspecting ? <InspectModal submission={inspecting} onClose={() => setInspecting(null)} /> : null}
      {editingRoom ? (
        <EditQuestionsModal
          room={editingRoom}
          onClose={() => setEditingRoom(null)}
          onSave={(cleaned) => onSaveEditedQuestions(editingRoom, cleaned)}
        />
      ) : null}
    </section>
  );
}

function normalizeCode(code) {
  return String(code || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function codeSimilarity(a, b) {
  const left = normalizeCode(a);
  const right = normalizeCode(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (longer.includes(shorter)) return shorter.length / longer.length;
  // Character-bigram (Dice) similarity — robust for near-identical code.
  const bigrams = (text) => {
    const counts = new Map();
    for (let i = 0; i < text.length - 1; i += 1) {
      const pair = text.slice(i, i + 2);
      counts.set(pair, (counts.get(pair) || 0) + 1);
    }
    return counts;
  };
  const leftPairs = bigrams(left);
  let rightTotal = 0;
  for (let i = 0; i < right.length - 1; i += 1) rightTotal += 1;
  let shared = 0;
  for (let i = 0; i < right.length - 1; i += 1) {
    const pair = right.slice(i, i + 2);
    const available = leftPairs.get(pair) || 0;
    if (available > 0) {
      shared += 1;
      leftPairs.set(pair, available - 1);
    }
  }
  const leftTotal = Math.max(1, left.length - 1);
  return (2 * shared) / (leftTotal + Math.max(1, rightTotal));
}

function similarStudentIds(submissions) {
  const flagged = new Set();
  const submitted = (submissions || []).filter((row) => row.status !== "in-progress" && (row.answers || []).length);
  for (let i = 0; i < submitted.length; i += 1) {
    for (let j = i + 1; j < submitted.length; j += 1) {
      const byNumber = new Map((submitted[j].answers || []).map((a) => [a.questionNumber, a.code || ""]));
      let compared = 0;
      let matches = 0;
      for (const answer of submitted[i].answers || []) {
        const other = normalizeCode(byNumber.get(answer.questionNumber) || "");
        const mine = normalizeCode(answer.code || "");
        if (!mine || !other) continue;
        compared += 1;
        if (codeSimilarity(mine, other) > 0.9) matches += 1;
      }
      if (compared > 0 && matches === compared) {
        flagged.add(submitted[i]._id);
        flagged.add(submitted[j]._id);
      }
    }
  }
  return flagged;
}

function MonitorTable({ submissions, onInspect, onReset, resettingId }) {
  const flaggedIds = similarStudentIds(submissions);
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="text-zinc-600">
          <tr>
            <th className="px-3 py-2">Roll No</th>
            <th className="px-3 py-2">Name</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Score</th>
            <th className="px-3 py-2">Violations</th>
            <th className="px-3 py-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {submissions.map((row) => (
            <tr key={row._id} className="border-t border-zinc-200">
              <td className="px-3 py-2 font-mono">{row.rollNo}</td>
              <td className="px-3 py-2">
                {row.studentName}
                {flaggedIds.has(row._id) ? (
                  <span className="ml-2 inline-flex rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800" title="Submitted code is over 90% similar to another student's">
                    High Code Similarity
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-2">
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${row.status === "in-progress" ? "bg-amber-500/15 text-amber-800" : "bg-emerald-500/15 text-emerald-700"}`}>
                  {row.status}
                </span>
              </td>
              <td className="px-3 py-2">{row.status === "in-progress" ? "—" : `${row.totalScore} / ${row.maxTotalScore}`}</td>
              <td className="px-3 py-2">{violationBadges(row.violations)}</td>
              <td className="px-3 py-2">
                <span className="inline-flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={() => onInspect(row)}>
                    <Eye size={14} /> Code + feedback
                  </button>
                  {row.status !== "in-progress" ? (
                    <button
                      type="button"
                      className="btn-secondary px-3 py-1 text-xs"
                      onClick={() => onReset(row)}
                      disabled={resettingId === row.studentId}
                    >
                      <RotateCcw size={14} /> {resettingId === row.studentId ? "Resetting..." : "Allow Re-attempt"}
                    </button>
                  ) : null}
                </span>
              </td>
            </tr>
          ))}
          {!submissions.length ? (
            <tr><td className="px-3 py-6 text-center text-zinc-600" colSpan={6}>No students have joined this room yet.</td></tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}


function InspectModal({ submission, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
      <div className="card max-h-[90vh] w-full max-w-4xl overflow-auto p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-zinc-900">{submission.studentName} · Roll {submission.rollNo}</h3>
            <p className="text-sm text-zinc-600">
              {submission.status} · Score {submission.totalScore}/{submission.maxTotalScore} ·{" "}
              {submission.violations?.tabSwitches || 0} tab switches, {submission.violations?.copyPasteAttempts || 0} copy/paste attempts
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose} aria-label="Close inspection"><X size={16} /></button>
        </div>
        {violationBadges(submission.violations)}
        <div className="mt-4 space-y-4">
          {(submission.answers || []).length ? submission.answers.map((answer) => (
            <article key={answer.questionNumber} className="glass-panel rounded-2xl p-4">
              <p className="text-sm font-semibold text-zinc-900">Question {answer.questionNumber} · Score {answer.score}</p>
              <p className="mt-1 text-sm text-zinc-700">{answer.feedback || "No feedback."}</p>
              <pre className="code-shell mt-3 overflow-auto p-4 text-xs leading-6">{answer.code || "(no code submitted)"}</pre>
            </article>
          )) : <p className="text-sm text-zinc-600">This student has not submitted any answers yet.</p>}
        </div>
      </div>
    </div>
  );
}

function EditQuestionsModal({ room, onClose, onSave }) {
  const [draft, setDraft] = useState(() =>
    (room.questions || []).map((q) => ({
      prompt: q.prompt || "",
      maxMarks: q.maxMarks ?? 10,
      timeLimitEnabled: Number(q.timeLimitMinutes) > 0,
      timeLimitMinutes: Number(q.timeLimitMinutes) > 0 ? String(q.timeLimitMinutes) : "",
    }))
  );
  const [localError, setLocalError] = useState("");
  const [saving, setSaving] = useState(false);

  function update(index, field, value) {
    setDraft((prev) => prev.map((q, i) => (i === index ? { ...q, [field]: value } : q)));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setLocalError("");
    const cleaned = draft
      .map((q, index) => ({
        questionNumber: index + 1,
        prompt: String(q.prompt || "").trim(),
        maxMarks: Math.max(1, Number(q.maxMarks) || 10),
        timeLimitMinutes:
          q.timeLimitEnabled && Number(q.timeLimitMinutes) > 0 ? Number(q.timeLimitMinutes) : null,
      }))
      .filter((q) => q.prompt);
    if (!cleaned.length) {
      setLocalError("Add at least one question prompt.");
      return;
    }
    setSaving(true);
    try {
      await onSave(cleaned);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
      <form className="card max-h-[90vh] w-full max-w-3xl space-y-4 overflow-auto p-5 sm:p-6" onSubmit={onSubmit}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-zinc-900">Edit Questions · {room.roomCode}</h3>
            <p className="text-sm text-zinc-600">
              {room.title} — changes apply to new joins and grading immediately, even while the room is active.
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose} aria-label="Close edit questions"><X size={16} /></button>
        </div>
        {localError ? <p className="text-sm text-red-700" role="alert">{localError}</p> : null}
        {draft.map((q, index) => (
          <QuestionFields
            key={index}
            q={q}
            index={index}
            canRemove={draft.length > 1}
            onChange={(field, value) => update(index, field, value)}
            onRemove={() => setDraft((prev) => prev.filter((_, i) => i !== index))}
          />
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setDraft((prev) => [...prev, { prompt: "", maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: "" }])}
          >
            <Plus size={14} /> Add question
          </button>
          <ImportQuestionsButton
            disabled={saving}
            onImport={(prompts) =>
              setDraft((prev) => [
                ...prev,
                ...prompts.map((prompt) => ({ prompt, maxMarks: 10, timeLimitEnabled: false, timeLimitMinutes: null })),
              ])
            }
          />
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save questions"}
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function QuestionFields({ q, index, canRemove, onChange, onRemove }) {
  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 p-3">
      <p className="text-xs font-semibold text-zinc-900">Question {index + 1}</p>
      <textarea
        className="input min-h-[72px]"
        value={q.prompt}
        onChange={(e) => onChange("prompt", e.target.value)}
        placeholder="Question prompt"
        aria-label={`Edit question ${index + 1} prompt`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-zinc-700">
          Max marks
          <input
            className="input w-24 px-2 py-1"
            type="number"
            min="1"
            value={q.maxMarks}
            onChange={(e) => onChange("maxMarks", e.target.value)}
            aria-label={`Question ${index + 1} max marks`}
          />
        </label>
        <span className="flex items-center gap-2 text-xs text-zinc-700">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(q.timeLimitEnabled)}
            aria-label={`Enable time limit for question ${index + 1}`}
            className={`timer-switch ${q.timeLimitEnabled ? "on" : ""}`}
            onClick={() => onChange("timeLimitEnabled", !q.timeLimitEnabled)}
          />
          Per-question timer (optional)
        </span>
        {q.timeLimitEnabled ? (
          <input
            className="input w-24 px-2 py-1"
            type="number"
            min="0.5"
            step="0.5"
            value={q.timeLimitMinutes}
            onChange={(e) => onChange("timeLimitMinutes", e.target.value)}
            placeholder="e.g. 3"
            aria-label={`Question ${index + 1} time limit in minutes`}
          />
        ) : null}
        <button
          type="button"
          className="btn-secondary ml-auto"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={`Remove question ${index + 1}`}
        >
          <Trash2 size={14} /> Remove
        </button>
      </div>
    </div>
  );
}

function ActiveRoomRoster({ submissions }) {
  const roster = submissions || [];
  return (
    <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4" aria-label="Active Room Roster">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
          <Users size={15} className="text-zinc-900" aria-hidden="true" /> Active Room Roster
        </span>
        <span className="inline-flex rounded-full bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-zinc-800">
          Students in Room: {roster.length}
        </span>
      </div>
      {roster.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {roster.map((row) => {
            const inProgress = row.status === "in-progress";
            return (
              <span
                key={row._id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${inProgress ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-zinc-200 bg-white text-zinc-700"}`}
                title={inProgress ? "In the exam now" : "Submitted"}
              >
                {inProgress ? (
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                ) : (
                  <Check size={12} className="text-emerald-600" aria-hidden="true" />
                )}
                <span className="font-mono font-semibold">{row.rollNo}</span>
                <span>{row.studentName}</span>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-sm text-zinc-500">No students have joined this room yet.</p>
      )}
    </div>
  );
}

function violationBadges(violations) {
  const tabSwitches = Number(violations?.tabSwitches) || 0;
  const copyPasteAttempts = Number(violations?.copyPasteAttempts) || 0;
  const badges = [];
  if (tabSwitches > 0) badges.push(<span key="tab" className="mr-1 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">{tabSwitches} Tab Switch{tabSwitches === 1 ? "" : "es"}</span>);
  if (copyPasteAttempts > 0) badges.push(<span key="paste" className="mr-1 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">{copyPasteAttempts} Paste Tr{copyPasteAttempts === 1 ? "y" : "ies"}</span>);
  if (!badges.length) return <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Clean</span>;
  return <span>{badges}</span>;
}
