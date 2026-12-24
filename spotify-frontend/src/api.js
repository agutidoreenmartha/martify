import { localRequest } from "./localApi";

// While you work with "npm run dev" the page is at localhost:3000 and the backend at
// localhost:8080. In the finished app (made with "npm run build") both come from the
// same address, so the links can be relative.
const BACKEND = import.meta.env.DEV ? "http://localhost:8080" : "";
export const API = `${BACKEND}/api`;

// Song and cover links are saved as full addresses like http://localhost:8080/api/files/....
// This keeps only the "/api/files/..." part, so they work wherever the app runs.
export function fileUrl(url) {
  if (!url) return url;
  const index = url.indexOf("/api/files/");
  return index >= 0 ? BACKEND + url.slice(index) : url;
}

export const BACKEND_DOWN = "Could not reach the backend. Is it running on port 8080?";

// One helper for every call to your Spring Boot API.
// It always returns { ok, status, data } and never throws.
// status 0 means the backend could not be reached (or the browser blocked the call).
// `body` can be a plain object (sent as JSON) or a FormData (used for file uploads).
async function serverRequest(path, { method = "GET", body } = {}) {
  const headers = {};
  const isForm = body instanceof FormData;
  // For a FormData the browser sets the content type itself, so we must not
  if (body && !isForm) headers["Content-Type"] = "application/json";

  // Send the login token with every request
  const token = localStorage.getItem("token");
  if (token) headers["Authorization"] = `Bearer ${token}`;

  try {
    const res = await fetch(API + path, {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });

    // 401 on a normal request means the token is missing, wrong or expired:
    // forget the login and go back to the login page
    if (res.status === 401 && !path.startsWith("/auth/")) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.reload();
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      // some replies (like 204) have no body, which is fine
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

// The phone edition has no server: it is built with VITE_LOCAL=true, and the phone itself
// answers the same requests (see localApi.js). Every other edition talks to the server.
export const LOCAL = import.meta.env.VITE_LOCAL === "true";

export function request(path, options) {
  return LOCAL ? localRequest(path, options) : serverRequest(path, options);
}
