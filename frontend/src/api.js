const API_BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options = {}) {
  const { headers: extraHeaders, ...rest } = options;
  let token = "";
  try {
    token = localStorage.getItem("codeverify_token") || "";
  } catch {
    token = "";
  }
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {}),
    },
    ...rest,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "Request failed");
    error.status = response.status;
    error.retryAfter = payload.retryAfter;
    error.queued = payload.queued;
    throw error;
  }
  return payload;
}

export function signupUser(body) {
  return request("/api/auth/signup", { method: "POST", body: JSON.stringify(body) });
}

export function loginUser(body) {
  return request("/api/auth/login", { method: "POST", body: JSON.stringify(body) });
}

export function fetchCurrentUser() {
  return request("/api/auth/me");
}

export function updateUserProfile(body) {
  return request("/api/auth/profile", { method: "PATCH", body: JSON.stringify(body) });
}

export function deleteUserAccount() {
  return request("/api/auth/account", { method: "DELETE" });
}

export function createExamRoom(body) {
  return request("/api/exam/create", { method: "POST", body: JSON.stringify(body) });
}

export function fetchMyExamRooms() {
  return request("/api/exam/my-rooms");
}

export function updateExamQuestions(roomCode, questions) {
  return request(`/api/exam/${encodeURIComponent(roomCode)}/questions`, {
    method: "PATCH",
    body: JSON.stringify({ questions }),
  });
}

export function toggleExamRoom(roomCode, body = {}) {
  return request(`/api/exam/${encodeURIComponent(roomCode)}/toggle`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function joinExamRoom(body) {
  return request("/api/exam/join", { method: "POST", body: JSON.stringify(body) });
}

export function logExamViolation(body) {
  return request("/api/exam/violation", { method: "POST", body: JSON.stringify(body) });
}

export function submitExam(body) {
  return request("/api/exam/submit", { method: "POST", body: JSON.stringify(body) });
}

export function fetchExamSubmissions(roomCode) {
  return request(`/api/exam/${encodeURIComponent(roomCode)}/submissions`);
}

export function fetchMyExamHistory() {
  return request("/api/exam/my-history");
}

export function resetExamAttempt(roomCode, studentId) {
  return request(`/api/exam/${encodeURIComponent(roomCode)}/reset/${encodeURIComponent(studentId)}`, {
    method: "PATCH",
    body: JSON.stringify({}),
  });
}

export function fetchHints(body) {
  return request("/api/hints", { method: "POST", body: JSON.stringify(body) });
}

export function startViva(body) {
  return request("/api/viva/start", { method: "POST", body: JSON.stringify(body) });
}

export function verifyAnswers(body) {
  return request("/api/verify-answers", { method: "POST", body: JSON.stringify(body) });
}

export function fetchVerification(verificationId) {
  return request(`/api/verify/${encodeURIComponent(verificationId)}`);
}

export function submitFeedback(body) {
  return request("/api/feedback", { method: "POST", body: JSON.stringify(body) });
}

export function fetchFeedbacks(password = "") {
  return request("/api/feedback", {
    headers: { "x-admin-password": password },
  });
}

export function adminLogin(password) {
  return request("/api/admin/login", {
    method: "POST",
    headers: { "x-admin-password": password },
    body: JSON.stringify({}),
  });
}

export function fetchSubmissions(password, params = {}) {
  const query = new URLSearchParams();
  if (params.rollNo) query.set("rollNo", params.rollNo);
  if (params.subject) query.set("subject", params.subject);
  if (params.assignmentTitle) query.set("assignmentTitle", params.assignmentTitle);
  const suffix = query.toString() ? `?${query}` : "";
  return request(`/api/admin/submissions${suffix}`, {
    headers: { "x-admin-password": password },
  });
}

export async function downloadCsv(password, params = {}) {
  const query = new URLSearchParams();
  if (params.rollNo) query.set("rollNo", params.rollNo);
  if (params.subject) query.set("subject", params.subject);
  if (params.assignmentTitle) query.set("assignmentTitle", params.assignmentTitle);
  const response = await fetch(`${API_BASE}/api/admin/export.csv?${query.toString()}`, {
    headers: {
      "x-admin-password": password,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Could not export CSV.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "codeverify-submissions.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
