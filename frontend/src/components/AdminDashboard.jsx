import { useEffect, useState } from "react";
import { Download, Lock, Search, X } from "lucide-react";
import { adminLogin, downloadCsv, fetchSubmissions } from "../api.js";
import { createWaterRipple } from "../uiEffects.js";
import { Skeleton } from "./Skeleton.jsx";

export default function AdminDashboard() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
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

  useEffect(() => {
    if (authed) load();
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
      if (err.status === 401) setAuthed(false);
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
      <form className="card mx-auto max-w-md p-6 sm:p-8" onSubmit={onLogin}>
        <div className="mb-4 flex items-center gap-2 text-cyan-300">
          <Lock size={18} />
          <h2 className="text-lg font-semibold text-white">Professor login</h2>
        </div>
        <p className="mb-5 text-sm text-slate-600">
          Enter ADMIN_PASSWORD. It is sent only as a request header.
        </p>
        <input
          className="input mb-4"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Admin password"
        />
        {error ? (
          <p className="mb-4 text-sm text-rose-200" role="alert">
            {error}
          </p>
        ) : null}
        <button
          className="action-button admin-action w-full"
          disabled={loginLoading}
          onPointerDown={createWaterRipple}
        >
          {loginLoading ? "Checking password..." : "Unlock dashboard"}
        </button>
      </form>
    );
  }

  return (
    <section className="space-y-4">
      <form
        className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          load();
        }}
      >
        <input
          className="input"
          placeholder="Roll number"
          value={rollNo}
          onChange={(event) => setRollNo(event.target.value)}
        />
        <select className="input" value={subject} onChange={(event) => setSubject(event.target.value)}>
          <option value="">All subjects</option>
          {subjects.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select
          className="input"
          value={assignmentTitle}
          onChange={(event) => setAssignmentTitle(event.target.value)}
        >
          <option value="">All assignments</option>
          {assignments.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <button className="btn-primary filter-action" disabled={loading}>
          <Search size={16} /> Filter
        </button>
        <button
          type="button"
          className="btn-secondary csv-action"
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

      {error ? <p className="text-sm text-rose-200">{error}</p> : null}

      <div className="card overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-indigo-50/80 text-slate-600">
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
              <tr key={row._id} className="border-t border-white/10">
                <td className="px-4 py-3 font-mono text-cyan-200">
                  {row.uniqueVerificationId}
                </td>
                <td className="px-4 py-3">{row.rollNo}</td>
                <td className="px-4 py-3">{row.studentName}</td>
                <td className="px-4 py-3">{row.subject}</td>
                <td className="px-4 py-3">{row.assignmentTitle}</td>
                <td className="px-4 py-3">
                  {row.completedQuestions.length} / {row.totalQuestions}
                </td>
                <td className="px-4 py-3">
                  <button className="btn-secondary px-3 py-1 text-xs" onClick={() => setSelected(row)}>
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td className="px-4 py-8 text-center text-slate-400" colSpan={7}>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="card max-h-[90vh] w-full max-w-4xl overflow-auto p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-white">
                  {selected.studentName} · Roll {selected.rollNo}
                </h3>
                <p className="text-sm text-slate-400">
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
                  <p className="text-sm font-semibold text-white">
                    Question {item.questionNumber} · Score {item.score}/5
                  </p>
                  <p className="mt-1 text-sm text-slate-400">{item.questionStatement}</p>
                  <pre className="code-shell mt-3 overflow-auto p-4 text-xs leading-6">
                    {item.submittedCode}
                  </pre>
                </article>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
