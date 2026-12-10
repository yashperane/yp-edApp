import { useEffect, useState } from "react";
import { Download, Lock, Search, X } from "lucide-react";
import { adminLogin, downloadCsv, fetchSubmissions } from "../api.js";

export default function AdminDashboard() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [rollNo, setRollNo] = useState("");
  const [title, setTitle] = useState("");
  const [titles, setTitles] = useState([]);
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authed) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load(nextPassword = password) {
    setLoading(true);
    setError("");
    try {
      const data = await fetchSubmissions(nextPassword, { rollNo, title });
      setRows(data.submissions || []);
      setTitles(data.titles || []);
    } catch (err) {
      setError(err.message);
      if (err.status === 401) {
        setAuthed(false);
      }
    } finally {
      setLoading(false);
    }
  }

  async function onLogin(event) {
    event.preventDefault();
    setError("");
    try {
      await adminLogin(password);
      setAuthed(true);
      await load(password);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!authed) {
    return (
      <form className="card mx-auto max-w-md p-6" onSubmit={onLogin}>
        <div className="mb-4 flex items-center gap-2 text-cyan-300">
          <Lock size={18} />
          <h2 className="text-lg font-semibold text-white">Professor login</h2>
        </div>
        <p className="mb-4 text-sm text-slate-400">Enter ADMIN_PASSWORD. It is sent only as a request header.</p>
        <input
          className="input mb-4"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Admin password"
        />
        {error ? <p className="mb-4 text-sm text-rose-200">{error}</p> : null}
        <button className="btn-primary w-full">Unlock dashboard</button>
      </form>
    );
  }

  return (
    <section className="space-y-4">
      <form
        className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <input
          className="input"
          placeholder="Search roll no"
          value={rollNo}
          onChange={(e) => setRollNo(e.target.value)}
        />
        <select className="input" value={title} onChange={(e) => setTitle(e.target.value)}>
          <option value="">All assignments</option>
          {titles.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button className="btn-primary" disabled={loading}>
          <Search size={16} /> Filter
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={async () => {
            try {
              await downloadCsv(password, { rollNo, title });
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
          <thead className="bg-slate-950/70 text-slate-400">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Roll</th>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Assignment</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Verified</th>
              <th className="px-4 py-3">Code</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row._id} className="border-t border-white/10">
                <td className="px-4 py-3 font-mono text-cyan-200">{row.uniqueVerificationId}</td>
                <td className="px-4 py-3">{row.rollNo}</td>
                <td className="px-4 py-3">{row.studentName}</td>
                <td className="px-4 py-3">{row.problemTitle}</td>
                <td className="px-4 py-3">{row.score}/3</td>
                <td className="px-4 py-3 text-slate-400">{new Date(row.verifiedAt).toLocaleString()}</td>
                <td className="px-4 py-3">
                  <button className="btn-secondary px-3 py-1 text-xs" onClick={() => setSelected(row)}>
                    View
                  </button>
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td className="px-4 py-8 text-center text-slate-400" colSpan={7}>
                  {loading ? "Loading..." : "No verified submissions yet."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="card max-h-[90vh] w-full max-w-3xl overflow-auto p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-white">
                {selected.studentName} · Roll {selected.rollNo}
              </h3>
              <button className="btn-secondary" onClick={() => setSelected(null)}>
                <X size={16} />
              </button>
            </div>
            <p className="mb-3 text-sm text-slate-400">{selected.problemTitle}</p>
            <pre className="overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-6 text-emerald-100">
              {selected.submittedCode}
            </pre>
          </div>
        </div>
      ) : null}
    </section>
  );
}
