import type { RequestHandler } from 'express';
import { AppError } from '../utils/AppError';

/** Final middleware for unmatched routes: forwards a 404 to the error handler. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(AppError.notFound());
};
