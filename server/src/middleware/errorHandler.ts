import type { ErrorRequestHandler, Request } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { logger } from '../config/logger';
import type { ApiErrorDetail } from '../types/api';
import { AppError } from '../utils/AppError';
import { sendError } from '../utils/apiResponse';
import { cleanupTempFile } from './upload';

interface BodyParserError extends Error {
  type?: string;
  status?: number;
}

function isBodyParserError(error: unknown): error is BodyParserError {
  return error instanceof Error && typeof (error as { type?: unknown }).type === 'string';
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

function getRequestId(req: Request): string {
  return String(req.id ?? 'unknown');
}

function formatZodIssues(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.') || '(root)',
    message: issue.message,
  }));
}

/**
 * Centralized error handler. Converts known error types into the standard
 * error envelope and never leaks stack traces or internal details to clients.
 */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (req.file?.path) {
    void cleanupTempFile(req.file.path);
  }

  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger.error({ requestId: getRequestId(req), code: error.code }, 'Operational server error');
    }
    sendError(res, error.statusCode, error.code, error.message, error.details);
    return;
  }

  if (error instanceof ZodError) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Request validation failed.', formatZodIssues(error));
    return;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'The uploaded file is too large.');
      return;
    }
    sendError(res, 400, 'VALIDATION_ERROR', `Invalid upload: ${error.message}.`);
    return;
  }

  if (isBodyParserError(error)) {
    if (error.type === 'entity.too.large') {
      sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
      return;
    }
    if (error.type === 'entity.parse.failed') {
      sendError(res, 400, 'VALIDATION_ERROR', 'Malformed JSON in request body.');
      return;
    }
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const details: ApiErrorDetail[] = Object.values(error.errors).map((issue) => ({
      path: issue.path ?? '(root)',
      message: issue.message,
    }));
    sendError(res, 400, 'VALIDATION_ERROR', 'Data validation failed.', details);
    return;
  }

  if (error instanceof mongoose.Error.CastError) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid identifier or value format.');
    return;
  }

  if (isDuplicateKeyError(error)) {
    sendError(res, 409, 'CONFLICT', 'A record with these details already exists.');
    return;
  }

  logger.error(
    {
      err: error,
      requestId: getRequestId(req),
      method: req.method,
      path: req.originalUrl,
    },
    'Unhandled error',
  );

  sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
};
