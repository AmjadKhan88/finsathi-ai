/** Shared API contracts mirrored from the FinSathi AI backend. */

export type DatabaseStatus =
  | "connected"
  | "connecting"
  | "disconnecting"
  | "disconnected"
  | "not_configured";

export interface HealthData {
  status: "ok";
  db: DatabaseStatus;
  environment: "development" | "test" | "production";
  uptimeSeconds: number;
  timestamp: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface ApiValidationDetail {
  path: string;
  message: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}
