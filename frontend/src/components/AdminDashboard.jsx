import { useEffect, useState } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { Download, Lock, Search, X } from "lucide-react";
import { adminLogin, downloadCsv, fetchFeedbacks, fetchSubmissions } from "../api.js";
import { getStoredUser } from "../authStore.js";
import { Skeleton } from "./Skeleton.jsx";
import TeacherExamDashboard from "./TeacherExamDashboard.jsx";

export default function AdminDashboard() {
  const [currentUser] = useState(() => getStoredUser());
  const isTeacher = currentUser?.role === "teacher";
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const portalTab = requestedTab === "lab" || requestedTab === "feedback" ? requestedTab : "exams";
  const [password, setPassword] = useState("");
  // Teachers already verified at signup — start authed so the portal (and
  // the Create Exam Room form) renders immediately, with no gate flash.
  const [authed, setAuthed] = useState(() => getStoredUser()?.role === "teacher");
  const [rollNo, setRollNo] = useState("");
  const [subject, setSubject] = useState("");
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [feedbacks, setFeedbacks] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackLoaded, setFeedbackLoaded] = useState(false);

  // Logged-in teachers enter the portal directly (they verified with the
  // Teacher Access Key at signup). The ADMIN_PASSWORD gate is only for
  // anonymous visitors to /admin; teachers reach Lab Verifications via JWT.

  useEffect(() => {
    if (authed) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  async function load(nextPassword = password) {
    setLoading(true);
    setError("");
    try {
      const data = await fetchSubmissions(nextPassword, {
        rollNo,
        subject,
        assignmentTitle,
      });
      setRows((data.submissions || []).map(normalizeSubmission));
      setSubjects(data.subjects || []);
      setAssignments(data.assignments || []);
    } catch (err) {
      setError(err.message);
      // Teachers authenticate via JWT, so a 401 must not bounce them to the
      // password gate. Anonymous (password) sessions still reset on 401.
      if (err.status === 401 && !isTeacher) setAuthed(false);
    } finally {
      setLoading(false);
    }

    function normalizeSubmission(row) {
      const completedQuestions = Array.isArray(row.completedQuestions)
        ? row.completedQuestions
        : [];

      if (
        completedQuestions.length === 0 &&
        row.submittedCode
      ) {
        completedQuestions.push({
          questionNumber: 1,
          questionStatement: row.problemTitle || "Legacy verified submission",
          submittedCode: row.submittedCode,
          score: Number(row.score) || 0,
          verifiedAt: row.verifiedAt,
        });
      }

      return {
        ...row,
        subject: row.subject || "C Programming",
        assignmentTitle: row.assignmentTitle || row.problemTitle || "Legacy assignment",
        totalQuestions: Number(row.totalQuestions) || 1,
        completedQuestions,
      };
    }
  }

  async function onLogin(event) {
    event.preventDefault();
    setError("");
    setLoginLoading(true);
    try {
      await adminLogin(password);
      setAuthed(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoginLoading(false);
    }
  }

  if (!authed) {
    return (
      <form
        className="mx-auto w-full max-w-md border border-zinc-200 bg-white font-sans text-zinc-900 shadow-sm"
        style={{ borderRadius: 12 }}
        onSubmit={onLogin}
      >
        <div className="flex items-center gap-2 border-b border-zinc-200 bg-white px-6 py-4 text-zinc-900" style={{ borderRadius: "12px 12px 0 0" }}>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white"><Lock size={15} /></span>
          <h2 className="text-sm font-semibold tracking-tight">System Admin</h2>
          <span className="ml-auto text-[11px] font-medium text-zinc-400">CodeVerify</span>
        </div>
        <div className="p-6">
          <p className="mb-5 text-sm leading-6 text-zinc-500">
            Enter the admin password to view verified lab submissions. It is sent only as a request header.
          </p>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-500" htmlFor="admin-password">
            Admin password
          </label>
          <input
            id="admin-password"
            className="mb-4 w-full border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
            style={{ borderRadius: 8 }}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••••"
            autoComplete="current-password"
          />
          {error ? (
            <p className="mb-4 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" style={{ borderRadius: 8 }} role="alert">
              {error}
            </p>
          ) : null}
          <button
            className="w-full bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 hover:text-white disabled:opacity-60"
            style={{ borderRadius: 8 }}
            disabled={loginLoading}
          >
            {loginLoading ? "Checking password..." : "Unlock dashboard"}
          </button>
        </div>
      </form>
    );
  }

  async function loadFeedbacks() {
    setFeedbackLoading(true);
    try {
      const data = await fetchFeedbacks(password);
      setFeedbacks(data.feedbacks || []);
      setFeedbackLoaded(true);
    } catch (err) {
      setError(err.message || "Could not load feedbacks.");
    } finally {
      setFeedbackLoading(false);
    }
  }

  const showExamTab = isTeacher && portalTab === "exams";
  const showLabTab = (!isTeacher || portalTab === "lab") && portalTab !== "feedback";
  const showFeedbackTab = portalTab === "feedback";

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="System Admin sections">
        {isTeacher ? (
          <SubTabLink to="/admin?tab=exams" active={portalTab === "exams"}>Exam Rooms &amp; Live Proctor</SubTabLink>
        ) : null}
        <SubTabLink to="/admin?tab=lab" active={portalTab === "lab"}>Lab Verifications</SubTabLink>
        <SubTabLink
          to="/admin?tab=feedback"
          active={portalTab === "feedback"}
          onClick={() => {
            if (!feedbackLoaded) loadFeedbacks();
          }}
        >
          Feedback &amp; Bug Reports
        </SubTabLink>
      </div>

      {showFeedbackTab ? (
        <FeedbackTab
          feedbacks={feedbacks}
          loading={feedbackLoading}
          onRefresh={loadFeedbacks}
        />
      ) : null}

      {showExamTab ? <TeacherExamDashboard user={currentUser} /> : null}

      {showLabTab ? (
      <>
      <div className="border border-zinc-200 bg-white text-zinc-900 shadow-sm" style={{ borderRadius: 12 }}>
        <div className="flex items-center gap-2 px-5 py-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white"><Lock size={15} /></span>
          <h2 className="text-sm font-semibold tracking-tight">System Admin</h2>
          <span className="text-xs text-zinc-500">Lab Assignment Verifications</span>
          <span className="ml-auto hidden text-[11px] font-medium text-zinc-400 sm:block">CodeVerify</span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border border-zinc-200 bg-white p-4" style={{ borderRadius: 12 }}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Total verifications</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{rows.length}</p>
        </div>
        <div className="border border-zinc-200 bg-white p-4" style={{ borderRadius: 12 }}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Subjects</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{subjects.length}</p>
        </div>
        <div className="border border-zinc-200 bg-white p-4" style={{ borderRadius: 12 }}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Assignments</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{assignments.length}</p>
        </div>
      </div>

      <form
        className="grid gap-3 border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto]"
        style={{ borderRadius: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
      >
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            className="w-full border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
            style={{ borderRadius: 8 }}
            placeholder="Roll number"
            value={rollNo}
            onChange={(event) => setRollNo(event.target.value)}
          />
        </div>
        <select
          className="border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
          style={{ borderRadius: 8 }}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        >
          <option value="">All subjects</option>
          {subjects.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select
          className="border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900"
          style={{ borderRadius: 8 }}
          value={assignmentTitle}
          onChange={(event) => setAssignmentTitle(event.target.value)}
        >
          <option value="">All assignments</option>
          {assignments.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <button className="bg-zinc-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-zinc-800 hover:text-white disabled:opacity-60" style={{ borderRadius: 8 }} disabled={loading}>
          Filter
        </button>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-2 border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50"
          style={{ borderRadius: 8 }}
          onClick={async () => {
            try {
              await downloadCsv(password, { rollNo, subject, assignmentTitle });
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <Download size={16} /> CSV
        </button>
      </form>

      {error ? (
        <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" style={{ borderRadius: 8 }} role="alert">
          {error}
        </p>
      ) : null}

      <div className="overflow-x-auto border border-zinc-200 bg-white" style={{ borderRadius: 12 }}>
        <table className="min-w-full text-left text-sm text-zinc-900">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">Verification ID</th>
              <th className="px-4 py-3">Roll</th>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Assignment</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Code</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row._id} className="border-t border-zinc-100 hover:bg-zinc-50">
                <td className="px-4 py-3 font-mono text-zinc-600">{row.uniqueVerificationId}</td>
                <td className="px-4 py-3 font-mono">{row.rollNo}</td>
                <td className="px-4 py-3 font-medium">{row.studentName}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-700">{row.subject}</span>
                </td>
                <td className="px-4 py-3">{row.assignmentTitle}</td>
                <td className="px-4 py-3 tabular-nums">{row.completedQuestions.length} / {row.totalQuestions}</td>
                <td className="px-4 py-3">
                  <button
                    className="border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50"
                    style={{ borderRadius: 8 }}
                    onClick={() => setSelected(row)}
                  >
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td className="px-4 py-8 text-center text-zinc-500" colSpan={7}>
                  {loading ? (
                    <div className="mx-auto max-w-lg space-y-3" aria-label="Loading submissions">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-4 w-3/5" />
                    </div>
                  ) : "No verified submissions yet."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm">
          <div className="card max-h-[90vh] w-full max-w-4xl overflow-auto p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-zinc-900">
                  {selected.studentName} · Roll {selected.rollNo}
                </h3>
                <p className="text-sm text-zinc-600">
                  {selected.subject} · {selected.assignmentTitle}
                </p>
              </div>
              <button className="btn-secondary" onClick={() => setSelected(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="space-y-5">
              {selected.completedQuestions.map((item) => (
                <article key={item.questionNumber} className="glass-panel rounded-2xl p-4">
                  <p className="text-sm font-semibold text-zinc-900">
                    Question {item.questionNumber} · Score {item.score}/5
                  </p>
                  <p className="mt-1 text-sm text-zinc-600">{item.questionStatement}</p>
                  <pre className="code-shell mt-3 overflow-auto p-4 text-xs leading-6">
                    {item.submittedCode}
                  </pre>
                </article>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      </>
      ) : null}
    </section>
  );
}

// --- Feedback & Bug Reports sub-tab (System Admin) ---

function SubTabLink({ to, active, onClick, children }) {
  return (
    <NavLink
      to={to}
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-lg px-3 py-2 text-sm transition-colors ${
        active
          ? "bg-zinc-900 font-medium text-white shadow-sm hover:bg-zinc-800 hover:text-white"
          : "bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      }`}
    >
      {children}
    </NavLink>
  );
}

const FEEDBACK_BADGE_CLASSES = {
  "Bug Report": "border-red-200 bg-red-50 text-red-700",
  "Feature Request": "border-emerald-200 bg-emerald-50 text-emerald-700",
  Feedback: "border-zinc-200 bg-zinc-100 text-zinc-800",
};

function formatFeedbackDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function FeedbackTab({ feedbacks, loading, onRefresh }) {
  const rows = feedbacks || [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-zinc-900">Feedback &amp; Bug Reports</h3>
        <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-700">
          {rows.length} {rows.length === 1 ? "entry" : "entries"}
        </span>
        <button
          type="button"
          className="ml-auto border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50"
          style={{ borderRadius: 8 }}
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="overflow-x-auto border border-zinc-200 bg-white" style={{ borderRadius: 12 }}>
        <table className="min-w-full text-left text-sm text-zinc-900">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Message</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row._id} className="border-t border-zinc-100 align-top hover:bg-zinc-50">
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${FEEDBACK_BADGE_CLASSES[row.type] || FEEDBACK_BADGE_CLASSES.Feedback}`}
                  >
                    {row.type || "Feedback"}
                  </span>
                </td>
                <td className="px-4 py-3 font-medium">{row.name}</td>
                <td className="px-4 py-3">{row.role || "Student"}</td>
                <td className="max-w-[180px] truncate px-4 py-3 text-zinc-700" title={row.contact}>{row.contact}</td>
                <td className="max-w-md whitespace-pre-wrap px-4 py-3 text-zinc-700">{row.message}</td>
                <td className="whitespace-nowrap px-4 py-3 text-zinc-600">{formatFeedbackDate(row.createdAt)}</td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td className="px-4 py-8 text-center text-zinc-500" colSpan={6}>
                  {loading ? "Loading feedbacks..." : "No feedback or bug reports yet."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
