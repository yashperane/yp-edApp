import { useEffect, useState } from "react";
import { Loader2, MessageSquareWarning, Send } from "lucide-react";
import { submitFeedback } from "../api.js";
import { getStoredUser } from "../authStore.js";
import { useNotifications } from "../context/NotificationContext.jsx";

const FEEDBACK_TYPES = ["Feedback", "Bug Report", "Feature Request"];

const TYPE_HINTS = {
  Feedback: "Tell us what worked well — or what felt off.",
  "Bug Report": "Describe what broke, and the steps to reproduce it.",
  "Feature Request": "Describe the improvement you'd love to see.",
};

export default function FeedbackPage() {
  const [type, setType] = useState("Feedback");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const { showToast } = useNotifications();

  // Auto-fill name/contact from the logged-in account (contact stays editable
  // so users can provide a phone number instead of their email).
  useEffect(() => {
    const user = getStoredUser();
    if (!user) return;
    if (user.name) setName((prev) => prev || user.name);
    if (user.email) setContact((prev) => prev || user.email);
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    const trimmedName = name.trim();
    const trimmedContact = contact.trim();
    const trimmedMessage = message.trim();
    if (!trimmedName || !trimmedContact || !trimmedMessage) {
      setError("Please fill in your name, contact and message.");
      return;
    }
    setSubmitting(true);
    try {
      const user = getStoredUser();
      await submitFeedback({
        name: trimmedName,
        contact: trimmedContact,
        message: trimmedMessage,
        type,
        role: user?.role === "teacher" ? "Teacher" : "Student",
      });
      setMessage("");
      showToast("Thank you! Your feedback has been submitted.", "success");
    } catch (err) {
      setError(err.message || "Could not submit your feedback. Please try again.");
      showToast(err.message || "Could not submit your feedback. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl space-y-6">
      <div>
        <div className="flex items-center gap-2 text-zinc-900">
          <MessageSquareWarning size={18} aria-hidden="true" />
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">Feedback &amp; Bug Report</h1>
        </div>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Found a bug, want a feature, or just want to share how CodeVerify is working for you?
          Send it below — every submission goes straight to the System Admin.
        </p>
      </div>

      <form className="card space-y-4 p-5 sm:p-6" onSubmit={onSubmit}>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-600">Type</p>
          <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1" role="radiogroup" aria-label="Feedback type">
            {FEEDBACK_TYPES.map((option) => {
              const active = type === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setType(option)}
                  className={`rounded-lg px-3 py-2 text-sm transition-colors ${
                    active
                      ? "bg-zinc-900 font-medium text-white shadow-sm hover:bg-zinc-800 hover:text-white"
                      : "text-zinc-700 hover:bg-white/70 hover:text-zinc-900"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-zinc-500">{TYPE_HINTS[type]}</p>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600">Name</span>
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your full name"
            required
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600">
            Gmail or Contact Number
          </span>
          <input
            className="input"
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            placeholder="you@gmail.com or +91 98XXXXXXXX"
            required
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-zinc-600">Message</span>
          <textarea
            className="input min-h-36"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={TYPE_HINTS[type]}
            required
          />
        </label>

        {error ? (
          <p className="status-message error rounded-xl px-3 py-2 text-sm" role="alert">{error}</p>
        ) : null}

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? <Loader2 className="animate-spin" size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
          {submitting ? "Submitting..." : "Submit"}
        </button>
      </form>
    </section>
  );
}
