import { API_BASE } from './config';

/** Error from the API. `code` is the server's machine-readable error (e.g. 'validation_failed'). */
export class ApiError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
    this.name = 'ApiError';
  }
}

/** Thin fetch wrapper. Cookies (the session) are always sent; backend is same-origin-ish. */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `request_failed_${res.status}`, res.status);
  }
  if (res.status === 204) return undefined as T; // no body (e.g. DELETE)
  return (await res.json()) as T;
}

export const api = {
  get: <T>(p: string) => request<T>(p),
  post: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  put: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  del: <T>(p: string) => request<T>(p, { method: 'DELETE' }),
};
