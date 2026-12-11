import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { loginUser, signupUser } from "../api.js";
import { saveAuthSession, setGuestMode } from "../authStore.js";

const inputClass =
  "h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 outline-none transition focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900";

export default function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState("signup");
  const [role, setRole] = useState("student");
  const [showPassword, setShowPassword] = useState(false);
  const [showTeacherKey, setShowTeacherKey] = useState(false);
  const [form, setForm] = useState({
    name: "",
    rollNo: "",
    email: "",
    password: "",
    department: "",
    teacherKey: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data =
        mode === "signup"
          ? await signupUser({
              name: form.name.trim(),
              email: form.email.trim(),
              password: form.password,
              role,
              rollNo: role === "student" ? form.rollNo.trim() : "",
              department: role === "teacher" ? form.department.trim() : "",
              teacherKey: role === "teacher" ? form.teacherKey.trim() : "",
            })
          : await loginUser({
              email: form.email.trim(),
              password: form.password,
            });
      saveAuthSession(data);
      navigate(data.user?.role === "teacher" ? "/admin" : "/");
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function onExploreAsGuest() {
    setGuestMode(true);
    navigate("/");
  }

  return (
    <section className="mx-auto w-full max-w-md px-4 py-6 sm:px-0">
      <form
        onSubmit={onSubmit}
        className="space-y-3 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm"
        style={{ fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}
      >
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900">
            {mode === "signup" ? "Create your account" : "Welcome back"}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            {mode === "signup"
              ? "Students use their roll number. Teachers use the department access key."
              : "Log in to continue. Your session stays active across page reloads."}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-lg border border-zinc-200 bg-zinc-100 p-1" role="tablist" aria-label="Authentication mode">
          <SegmentButton active={mode === "signup"} onClick={() => { setMode("signup"); setError(""); }}>
            Sign up
          </SegmentButton>
          <SegmentButton active={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>
            Log in
          </SegmentButton>
        </div>

        {mode === "signup" ? (
          <div className="grid grid-cols-2 rounded-lg border border-zinc-200 bg-zinc-100 p-1" role="tablist" aria-label="Account role">
            <SegmentButton active={role === "student"} onClick={() => { setRole("student"); setError(""); }}>
              Student
            </SegmentButton>
            <SegmentButton active={role === "teacher"} onClick={() => { setRole("teacher"); setError(""); }}>
              Teacher
            </SegmentButton>
          </div>
        ) : null}

        <div className="space-y-3">
          {mode === "signup" ? (
            <Field label="Full name">
              <input required className={inputClass} value={form.name} onChange={(e) => update("name", e.target.value)} autoComplete="name" placeholder="Rahul Patil" />
            </Field>
          ) : null}

          {mode === "signup" && role === "student" ? (
            <Field label="Roll number">
              <input required className={inputClass} value={form.rollNo} onChange={(e) => update("rollNo", e.target.value)} autoComplete="off" placeholder="BCA-24" />
            </Field>
          ) : null}

          <Field label="Email">
            <input required type="email" className={inputClass} value={form.email} onChange={(e) => update("email", e.target.value)} autoComplete="email" placeholder="you@university.edu" />
          </Field>

          <Field label="Password">
            <div className="relative">
              <input
                required
                type={showPassword ? "text" : "password"}
                className={`${inputClass} pr-10`}
                minLength={mode === "signup" ? 6 : undefined}
                value={form.password}
                onChange={(e) => update("password", e.target.value)}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-zinc-700"
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>


          {mode === "signup" && role === "teacher" ? (
            <>
              <Field label="Department / Subject">
                <input className={inputClass} value={form.department} onChange={(e) => update("department", e.target.value)} placeholder="e.g. Computer Science" />
              </Field>
              <Field label="Teacher Access Key">
                <div className="relative">
                  <input
                    required
                    type={showTeacherKey ? "text" : "password"}
                    className={`${inputClass} pr-10`}
                    value={form.teacherKey}
                    onChange={(e) => update("teacherKey", e.target.value)}
                    autoComplete="off"
                    placeholder="Enter access key"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTeacherKey((v) => !v)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-zinc-700"
                    aria-label={showTeacherKey ? "Hide access key" : "Show access key"}
                    tabIndex={-1}
                  >
                    {showTeacherKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
            </>
          ) : null}
        </div>

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <div className="space-y-2 pt-1">
          <button
            type="submit"
            disabled={loading}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? <Loader2 className="animate-spin" size={16} /> : null}
            {loading ? "Please wait..." : mode === "signup" ? "Create account" : "Log in"}
          </button>
          <button
            type="button"
            onClick={onExploreAsGuest}
            className="w-full rounded-lg border border-zinc-300 bg-zinc-50 py-2.5 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
          >
            Explore Platform Without Signup →
          </button>
        </div>

        <p className="text-center text-sm text-zinc-500">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button type="button" className="font-medium text-zinc-900 underline-offset-4 hover:underline" onClick={() => { setMode("login"); setError(""); }}>
                Log in
              </button>
            </>
          ) : (
            <>
              New here?{" "}
              <button type="button" className="font-medium text-zinc-900 underline-offset-4 hover:underline" onClick={() => { setMode("signup"); setError(""); }}>
                Create an account
              </button>
            </>
          )}
        </p>
      </form>
    </section>
  );
}

function SegmentButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
        active ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
      }`}
    >
      {children}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-zinc-700">{label}</span>
      {children}
    </label>
  );
}
