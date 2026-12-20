import type { RequestHandler } from 'express';
import { isDatabaseConnected } from '../config/db';
import { AppError } from '../utils/AppError';

/**
 * Fails fast with 503 instead of letting Mongoose buffer queries for 10
 * seconds when the database is not connected (for example, in local
 * development before MONGODB_URI is configured).
 */
export const requireDatabase: RequestHandler = (_req, _res, next) => {
  if (!isDatabaseConnected()) {
    next(
      new AppError(
        503,
        'SERVICE_UNAVAILABLE',
        'The database is not available right now. Please try again shortly.',
      ),
    );
    return;
  }
  next();
};
