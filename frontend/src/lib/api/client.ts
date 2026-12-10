import type { ApiErrorEnvelope } from "./types";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler: (() => void) | null = null;
let tokenGetter: (() => string | null) | null = null;

export function configureApiAuth(options: {
  getToken: () => string | null;
  onUnauthorized: () => void;
}) {
  tokenGetter = options.getToken;
  unauthorizedHandler = options.onUnauthorized;
}

function buildUrl(endpoint: string): string {
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const rawBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  if (!rawBase) {
    return `/api${normalizedEndpoint}`;
  }
  if (rawBase.endsWith("/api")) {
    return `${rawBase}${normalizedEndpoint}`;
  }
  return `${rawBase}/api${normalizedEndpoint}`;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit & { skipUnauthorizedCallback?: boolean } = {}
): Promise<T> {
  const { skipUnauthorizedCallback, headers, ...rest } = options;
  const token = tokenGetter?.();

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has("Content-Type") && rest.body) {
    mergedHeaders.set("Content-Type", "application/json");
  }
  if (token && !mergedHeaders.has("Authorization")) {
    mergedHeaders.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(buildUrl(endpoint), {
    ...rest,
    headers: mergedHeaders,
  });

  if (response.status === 401 && !skipUnauthorizedCallback) {
    unauthorizedHandler?.();
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const parsed = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const envelope = parsed as Partial<ApiErrorEnvelope> | null;
    if (envelope?.error) {
      throw new ApiError(
        response.status,
        envelope.error.code,
        envelope.error.message,
        envelope.error.details ?? {}
      );
    }
    throw new ApiError(response.status, "HTTP_ERROR", response.statusText || "Request failed");
  }

  return parsed as T;
}
