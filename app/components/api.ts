export const TOKEN_STORAGE_KEY = "twiggy_token";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface ErrorPayload {
  error?: string;
  message?: string;
  issues?: Array<{ message?: string; path?: Array<string | number> }>;
}

function extractErrorMessage(payload: ErrorPayload | null, status: number): { code: string; message: string } {
  if (!payload) {
    return { code: "request_failed", message: `Request failed (${status})` };
  }
  const code = payload.error ?? "request_failed";
  if (payload.message) {
    return { code, message: payload.message };
  }
  if (payload.issues && payload.issues.length > 0) {
    const first = payload.issues[0];
    const field = first.path?.length ? `${first.path.join(".")}: ` : "";
    return { code, message: `${field}${first.message ?? "Invalid input"}` };
  }
  return { code, message: payload.error ?? `Request failed (${status})` };
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    token?: string | null;
    body?: unknown;
    onUnauthorized?: () => void;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = "GET", token, body, onUnauthorized, signal } = options;
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  if (res.status === 401) {
    onUnauthorized?.();
  }

  const data = (await res.json().catch(() => null)) as T | ErrorPayload | null;
  if (!res.ok) {
    const { code, message } = extractErrorMessage(data as ErrorPayload | null, res.status);
    throw new ApiError(res.status, code, message);
  }

  return data as T;
}
