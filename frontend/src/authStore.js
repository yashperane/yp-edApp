const TOKEN_KEY = "codeverify_token";
const USER_KEY = "codeverify_user";
const GUEST_KEY = "codeverify_guest";

function readUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function getStoredUser() {
  return readUser();
}

// Guest mode: free exploration without an account (no token/user is stored).
// Live exam rooms still require a real student login — see StudentExamRoom.
export function isGuestMode() {
  try {
    return localStorage.getItem(GUEST_KEY) === "1";
  } catch {
    return false;
  }
}

export function setGuestMode(enabled = true) {
  try {
    if (enabled) localStorage.setItem(GUEST_KEY, "1");
    else localStorage.removeItem(GUEST_KEY);
  } catch {
    // Storage unavailable — guest choice simply won't persist.
  }
  notifyAuthChange();
}

export function saveAuthSession({ token, user }) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.removeItem(GUEST_KEY); // real login supersedes guest mode
  } catch {
    // Storage unavailable — session simply won't persist.
  }
  notifyAuthChange();
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(GUEST_KEY);
  } catch {
    // ignore
  }
  notifyAuthChange();
}

function notifyAuthChange() {
  window.dispatchEvent(new Event("codeverify-auth-change"));
}
