const API_BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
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
    headers: { "x-admin-password": password },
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
