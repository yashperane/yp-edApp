import { useEffect, useState } from "react";
import { Loader2, LogOut, Trash2, X } from "lucide-react";
import { deleteUserAccount, updateUserProfile } from "../api.js";
import { useNotifications } from "../context/NotificationContext.jsx";

export function getInitials(name) {
  return (
    ((name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("")) || "?"
  );
}

const FIELD_LABEL_CLASS = "mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600";

// Account Details & Settings modal — details + inline update form + Sign Out
// + Delete Account (custom confirmDialog). Theme: white/zinc-900 monochrome.
export default function AccountModal({ user, onClose, onSignOut, onProfileUpdated }) {
  const isTeacher = user?.role === "teacher";
  const [name, setName] = useState(user?.name || "");
  const [rollNo, setRollNo] = useState(user?.rollNo || "");
  const [department, setDepartment] = useState(user?.department || "");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const { showToast, confirmDialog } = useNotifications();

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setRollNo(user.rollNo || "");
    setDepartment(user.department || "");
    setNewPassword("");
  }, [user?.id, user?.name, user?.rollNo, user?.department]);

  if (!user) return null;

  const details = [
    { label: "Name", value: user.name || "—" },
    { label: "Email", value: user.email || "—" },
    { label: "Role", value: isTeacher ? "Teacher" : "Student" },
    isTeacher
      ? { label: "Department", value: user.department || "—" }
      : { label: "Roll No", value: user.rollNo || "—" },
  ];

  async function onSave(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const body = { name: name.trim() };
      if (isTeacher) body.department = department.trim();
      else body.rollNo = rollNo.trim();
      if (newPassword) body.newPassword = newPassword;
      const data = await updateUserProfile(body);
      setNewPassword("");
      showToast("Profile updated.", "success");
      onProfileUpdated?.(data.user);
    } catch (err) {
      setError(err.message || "Could not update profile.");
      showToast(err.message || "Could not update profile.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    const ok = await confirmDialog({
      title: "Delete account?",
      message:
        "This will permanently delete your CodeVerify account and cannot be undone. Your saved work and exam records will no longer be accessible.",
      confirmText: "Delete Account",
      cancelText: "Cancel",
      variant: "destructive",
    });
    if (!ok) return;
    setDeleting(true);
    setError("");
    try {
      await deleteUserAccount();
      showToast("Account deleted.", "success");
      onSignOut?.();
    } catch (err) {
      setError(err.message || "Could not delete account.");
      showToast(err.message || "Could not delete account.", "error");
      setDeleting(false);
    }
  }
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Account details and settings" onClick={onClose}>
      <div className="card max-h-[90vh] w-full max-w-md overflow-auto p-6" onClick={(event) => event.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white" aria-hidden="true">
              {getInitials(user.name)}
            </span>
            <div>
              <h3 className="text-base font-semibold text-zinc-900">Account Details &amp; Settings</h3>
              <p className="text-sm text-zinc-600">{user.name}</p>
            </div>
          </div>
          <button type="button" className="btn-secondary px-2 py-1" onClick={onClose} aria-label="Close account settings">
            <X size={16} />
          </button>
        </div>

        <dl className="mb-5 grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          {details.map((row) => (
            <div key={row.label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{row.label}</dt>
              <dd className="mt-0.5 truncate text-sm font-medium text-zinc-900" title={row.value}>{row.value}</dd>
            </div>
          ))}
        </dl>

        {error ? (
          <p className="status-message error mb-4 rounded-xl px-3 py-2 text-sm" role="alert">{error}</p>
        ) : null}

        <form onSubmit={onSave} className="space-y-3">
          <label className="block">
            <span className={FIELD_LABEL_CLASS}>Full name</span>
            <input className="input" value={name} onChange={(event) => setName(event.target.value)} required placeholder="Your full name" />
          </label>
          {isTeacher ? (
            <label className="block">
              <span className={FIELD_LABEL_CLASS}>Department</span>
              <input className="input" value={department} onChange={(event) => setDepartment(event.target.value)} placeholder="e.g. BCA" />
            </label>
          ) : (
            <label className="block">
              <span className={FIELD_LABEL_CLASS}>Roll number</span>
              <input className="input" value={rollNo} onChange={(event) => setRollNo(event.target.value)} required placeholder="e.g. 42" />
            </label>
          )}
          <label className="block">
            <span className={FIELD_LABEL_CLASS}>New password (leave blank to keep current)</span>
            <input className="input" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="At least 6 characters" autoComplete="new-password" />
          </label>
          <button type="submit" className="btn-primary w-full" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" size={16} /> : null}
            {saving ? "Saving..." : "Update Profile / Password"}
          </button>
        </form>

        <div className="mt-5 space-y-2 border-t border-zinc-200 pt-5">
          <button type="button" className="btn-secondary w-full" onClick={onSignOut}>
            <LogOut size={15} aria-hidden="true" /> Sign Out
          </button>
          <button
            type="button"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50"
            onClick={onDelete}
            disabled={deleting}
          >
            {deleting ? <Loader2 className="animate-spin" size={15} /> : <Trash2 size={15} aria-hidden="true" />}
            {deleting ? "Deleting..." : "Delete Account"}
          </button>
        </div>
      </div>
    </div>
  );
}
