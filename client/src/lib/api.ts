import axios, { AxiosError } from "axios";
import type { ApiFailure, ApiResponse, ApiValidationDetail } from "@/types/api";

const FALLBACK_API_URL = "http://localhost:5000/api";

/**
 * Base URL of the FinSathi backend API, configured through
 * `NEXT_PUBLIC_API_URL` (see `.env.example`). Trailing slashes are removed so
 * request paths can be written as `/health`, `/auth/login`, etc.
 */
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || FALLBACK_API_URL
).replace(/\/+$/, "");

declare module "axios" {
  export interface AxiosRequestConfig {
    /** Do not attach the access token and do not run the refresh-and-retry flow. */
    skipAuth?: boolean;
    /** Internal marker so a request is retried at most once after a token refresh. */
    _retry?: boolean;
  }
}

/**
 * Shared Axios instance.
 *
 * - `withCredentials` sends the HttpOnly refresh cookie (`Path=/api/auth`) to
 *   the refresh and logout endpoints.
 * - A request interceptor attaches the in-memory access token as a Bearer header.
 * - A response interceptor catches 401 responses, rotates the refresh cookie
 *   once (single-flight across concurrent requests), and retries the request.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

// ---------------------------------------------------------------------------
// Access token + session-expiry notifications
// ---------------------------------------------------------------------------

let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
const sessionExpiredListeners = new Set<() => void>();

/**
 * Stores the short-lived access token in memory only. It is never written to
 * localStorage/sessionStorage; a page reload re-acquires it from the HttpOnly
 * refresh cookie via `POST /api/auth/refresh`.
 */
export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

/** Subscribes to session expiry (refresh failed / session revoked). Returns an unsubscribe function. */
export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function emitSessionExpired(): void {
  for (const listener of sessionExpiredListeners) {
    listener();
  }
}

/**
 * Rotates the refresh cookie and stores the new access token.
 * Concurrent callers share one in-flight request so a single-use refresh
 * token is never presented twice. Returns `null` when the session is invalid.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await apiClient.post<ApiResponse<{ accessToken: string }>>(
          "/auth/refresh",
          undefined,
          { skipAuth: true },
        );
        const token = response.data.success ? response.data.data.accessToken : null;
        setAccessToken(token);
        if (!token) emitSessionExpired();
        return token;
      } catch {
        setAccessToken(null);
        emitSessionExpired();
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

const AUTH_FLOW_PATHS = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

function isAuthFlowRequest(url: string | undefined): boolean {
  if (!url) return false;
  return AUTH_FLOW_PATHS.some((path) => url.endsWith(path) || url.includes(`${path}?`));
}

apiClient.interceptors.request.use((config) => {
  if (accessToken && !config.skipAuth) {
    config.headers.set("Authorization", `Bearer ${accessToken}`);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!(error instanceof AxiosError) || error.response?.status !== 401) {
      throw error;
    }

    const config = error.config;
    if (
      !config ||
      config.skipAuth ||
      config._retry ||
      isAuthFlowRequest(config.url) ||
      // Only retry once per request; a failed refresh means the session is over.
      !accessToken
    ) {
      throw error;
    }

    config._retry = true;
    const token = await refreshAccessToken();
    if (!token) throw error;

    return apiClient.request(config);
  },
);

/** Error thrown by service helpers when the API answers with a failure envelope. */
export class ApiClientError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly details?: unknown;

  constructor(message: string, options: { code?: string; status?: number; details?: unknown } = {}) {
    super(message);
    this.name = "ApiClientError";
    this.code = options.code ?? "UNKNOWN_ERROR";
    this.status = options.status;
    this.details = options.details;
  }
}

function isApiFailure(payload: unknown): payload is ApiFailure {
  if (typeof payload !== "object" || payload === null) return false;
  const candidate = payload as { success?: unknown; error?: unknown };
  return (
    candidate.success === false &&
    typeof candidate.error === "object" &&
    candidate.error !== null
  );
}

/**
 * Unwraps the backend's standard response envelope:
 *   { success: true, data }  ->  data
 *   { success: false, error } ->  throws ApiClientError
 */
export function unwrapApiResponse<T>(response: ApiResponse<T>): T {
  if (response.success) return response.data;
  throw new ApiClientError(response.error.message, {
    code: response.error.code,
    details: response.error.details,
  });
}

/** Converts an unknown thrown value (Axios, network, API failure) into a readable message. */
export function getApiErrorMessage(
  error: unknown,
  fallback = "Unable to reach the FinSathi API. Make sure the server is running and try again.",
): string {
  if (error instanceof ApiClientError) return error.message;

  if (error instanceof AxiosError) {
    const payload: unknown = error.response?.data;
    if (isApiFailure(payload)) return payload.error.message;

    if (error.code === "ECONNABORTED") {
      return "The FinSathi API took too long to respond. Please try again.";
    }
    if (!error.response) {
      return "Unable to reach the FinSathi API. Make sure the server is running and try again.";
    }
    return fallback;
  }

  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** Extracts field-level validation details from an API failure, if present. */
export function getApiValidationDetails(error: unknown): ApiValidationDetail[] {
  if (!(error instanceof AxiosError)) return [];
  const payload: unknown = error.response?.data;
  if (!isApiFailure(payload) || !Array.isArray(payload.error.details)) return [];

  return payload.error.details.filter(
    (detail): detail is ApiValidationDetail =>
      typeof detail === "object" &&
      detail !== null &&
      typeof (detail as ApiValidationDetail).path === "string" &&
      typeof (detail as ApiValidationDetail).message === "string",
  );
}

/** HTTP status of an Axios error, when available (used for session-expiry handling). */
export function getApiErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiClientError) return error.status;
  if (error instanceof AxiosError) return error.response?.status;
  return undefined;
}
