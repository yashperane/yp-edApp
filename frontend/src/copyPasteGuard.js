export const COPY_PASTE_TOAST_MESSAGE =
  "Copy-Paste is disabled. Please type your code manually to build logic.";

let toastTimer = null;

export function showCopyPasteToast() {
  if (typeof document === "undefined") return;
  let toast = document.getElementById("copy-paste-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "copy-paste-toast";
    toast.className = "copy-paste-toast";
    toast.setAttribute("role", "alert");
    document.body.appendChild(toast);
  }
  toast.textContent = COPY_PASTE_TOAST_MESSAGE;
  toast.classList.add("copy-paste-toast-visible");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("copy-paste-toast-visible");
  }, 3000);
}

export function blockCopyPaste(event) {
  event.preventDefault();
}

export function blockPasteWithToast(event) {
  event.preventDefault();
  showCopyPasteToast();
}
