import type { ErrorCode } from '../types/api';

interface AppErrorOptions {
  details?: unknown;
  isOperational?: boolean;
}

/**
 * Operational error with an HTTP status and a stable machine-readable code.
 * Anything thrown that is not an AppError is treated as an unexpected 500.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: unknown;
  readonly isOperational: boolean;

  constructor(statusCode: number, code: ErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = options.details;
    this.isOperational = options.isOperational ?? true;
    Error.captureStackTrace?.(this, AppError);
  }

  static badRequest(message = 'Invalid request.', details?: unknown): AppError {
    return new AppError(400, 'VALIDATION_ERROR', message, { details });
  }

  static unauthorized(message = 'Authentication is required.'): AppError {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'You do not have access to this resource.'): AppError {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'The requested resource was not found.'): AppError {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message: string, code: ErrorCode = 'CONFLICT', details?: unknown): AppError {
    return new AppError(409, code, message, { details });
  }

  static payloadTooLarge(message = 'The request payload is too large.'): AppError {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', message);
  }

  static unsupportedMediaType(message = 'The uploaded file type is not supported.'): AppError {
    return new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', message);
  }

  static unprocessable(code: ErrorCode, message: string, details?: unknown): AppError {
    return new AppError(422, code, message, { details });
  }

  static tooManyRequests(message = 'Too many requests. Please try again later.'): AppError {
    return new AppError(429, 'RATE_LIMITED', message);
  }

  static serviceUnavailable(message: string, code: ErrorCode = 'SERVICE_UNAVAILABLE'): AppError {
    return new AppError(503, code, message);
  }
}
