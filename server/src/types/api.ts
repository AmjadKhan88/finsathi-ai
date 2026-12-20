/**
 * Shared API response and error contracts.
 *
 * Success: { success: true, data: ... }
 * Failure: { success: false, error: { code, message, details? } }
 */

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'POSSIBLE_DUPLICATE'
  | 'CATEGORY_IN_USE'
  | 'IMPORT_ALREADY_CONFIRMED'
  | 'IMPORT_INVALID_STATE'
  | 'IMPORT_NO_TRANSACTIONS'
  | 'SCANNED_PDF_UNSUPPORTED'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

/** Union that keeps editor autocomplete for known codes while allowing new ones. */
export type ErrorCode = ApiErrorCode | (string & {});

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}
