export const API_ROOT =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const BASE_WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

export async function apiFetch(path: string, options?: RequestInit) {
  const url = path.startsWith("http") ? path : `${API_ROOT}${path}`;
  return fetch(url, {
    credentials: "include",
    ...options,
  });
}
