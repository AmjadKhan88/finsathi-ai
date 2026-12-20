import type { Response } from 'express';
import type { ApiFailure, ApiSuccess, ErrorCode } from '../types/api';

/** Sends the standard success envelope: `{ success: true, data }`. */
export function sendSuccess<T>(res: Response, data: T, statusCode = 200): void {
  const body: ApiSuccess<T> = { success: true, data };
  res.status(statusCode).json(body);
}

/** Sends the standard error envelope: `{ success: false, error }`. */
export function sendError(
  res: Response,
  statusCode: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
): void {
  const error: ApiFailure['error'] = { code, message };
  if (details !== undefined) error.details = details;

  const body: ApiFailure = { success: false, error };
  res.status(statusCode).json(body);
}
