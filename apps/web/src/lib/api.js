const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

export const AUTH_STORAGE_KEY = "canteen_auth";
export const AUTH_EXPIRED_EVENT = "auth:session-expired";

export class ApiError extends Error {
  constructor(status, message, fieldErrors) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors || {};
  }

  fieldError(field) {
    return this.fieldErrors[field];
  }
}

export function buildUrl(path, query) {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && `${value}`.length > 0) {
        url.searchParams.set(key, value);
      }
    });
  }
  return url;
}

export function loadStoredAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function notifySessionExpired() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, token, query } = options;

  const headers = { "Content-Type": "application/json" };
  const effectiveToken = token !== undefined ? token : loadStoredAuth()?.token;
  if (effectiveToken) {
    headers.Authorization = `Bearer ${effectiveToken}`;
  }

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkError) {
    throw new ApiError(0, "Cannot reach the server. Is the backend running?");
  }

  if (!response.ok) {
    let data = {};
    try {
      data = await response.json();
    } catch {
      // Non-JSON error body: fall through to the status-based message.
    }
    const message = data.message || data.error || `Request failed (${response.status})`;
    const error = new ApiError(response.status, message, data.fieldErrors);

    // Auto-logout on expired/invalid JWT — except auth endpoints themselves,
    // where a 401 is just a bad-credentials answer, not an expired session.
    const isAuthEndpoint = path.startsWith("/api/auth/");
    if (response.status === 401 && !isAuthEndpoint) {
      notifySessionExpired();
    }
    throw error;
  }

  if (response.status === 204) {
    return null;
  }
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return null;
  }
  return response.json();
}
