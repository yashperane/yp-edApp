import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

const NotificationContext = createContext(null);

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}

const TOAST_STYLES = {
  success: { icon: CheckCircle2, classes: "border-emerald-200 bg-emerald-50 text-emerald-800", iconClass: "text-emerald-600" },
  warning: { icon: AlertTriangle, classes: "border-amber-200 bg-amber-50 text-amber-800", iconClass: "text-amber-600" },
  error: { icon: XCircle, classes: "border-red-200 bg-red-50 text-red-700", iconClass: "text-red-600" },
  info: { icon: Info, classes: "border-zinc-200 bg-white text-zinc-800", iconClass: "text-zinc-900" },
};

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const confirmResolverRef = useRef(null);
  const idRef = useRef(0);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "info") => {
      if (!message) return;
      const id = ++idRef.current;
      setToasts((prev) => [...prev.slice(-4), { id, message: String(message), type: TOAST_STYLES[type] ? type : "info" }]);
      setTimeout(() => dismissToast(id), 3500);
    },
    [dismissToast]
  );

  const confirmDialog = useCallback(({ title, message, confirmText = "Confirm", cancelText = "Cancel", variant = "primary" } = {}) => {
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmState({
        title: title || "Are you sure?",
        message: message || "",
        confirmText,
        cancelText,
        variant: variant === "destructive" ? "destructive" : "primary",
      });
    });
  }, []);

  const settleConfirm = useCallback((value) => {
    if (confirmResolverRef.current) confirmResolverRef.current(value);
    confirmResolverRef.current = null;
    setConfirmState(null);
  }, []);

  return (
    <NotificationContext.Provider value={{ showToast, confirmDialog }}>
      {children}

      {/* Toasts — top-right, high contrast */}
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type];
          const Icon = style.icon;
          return (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium shadow-sm ${style.classes}`}
            >
              <Icon size={17} className={`mt-0.5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
              <p className="min-w-0 flex-1 leading-snug">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="shrink-0 rounded p-0.5 opacity-70 transition hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Confirmation modal — centered, backdrop-blurred */}
      {confirmState ? (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-label={confirmState.title}
          onClick={() => settleConfirm(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-zinc-900">{confirmState.title}</h3>
            {confirmState.message ? (
              <p className="mt-2 text-sm leading-6 text-zinc-600">{confirmState.message}</p>
            ) : null}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => settleConfirm(false)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100"
              >
                {confirmState.cancelText}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => settleConfirm(true)}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors ${
                  confirmState.variant === "destructive"
                    ? "bg-red-600 text-white hover:bg-red-700 hover:text-white"
                    : "bg-zinc-900 text-white hover:bg-zinc-800 hover:text-white"
                }`}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </NotificationContext.Provider>
  );
}
