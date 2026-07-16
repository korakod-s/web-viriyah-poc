const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiBaseUrl() {
  return (process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

export function apiUrl(path: string) {
  return `${apiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function requestJson<T>(
  path: string,
  init?: RequestInit,
  fallbackMessage = "Request failed"
): Promise<T> {
  const response = await fetch(apiUrl(path), init);

  if (!response.ok) {
    const responseText = await response.text();
    throw new ApiError(responseText || fallbackMessage, response.status);
  }

  // Void endpoints (e.g. task-complete) return 200/204 with an empty body — don't try to JSON.parse
  // an empty string (that throws). Treat any empty body as "no content".
  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  return (text ? (JSON.parse(text) as T) : (undefined as T));
}
