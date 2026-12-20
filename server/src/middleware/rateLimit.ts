import { rateLimit } from 'express-rate-limit';
import type { Request, Response } from 'express';
import { env } from '../config/env';
import { sendError } from '../utils/apiResponse';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

function handleRateLimited(_req: Request, res: Response): void {
  sendError(res, 429, 'RATE_LIMITED', 'Too many requests. Please slow down and try again later.');
}

function shouldSkip(req: Request): boolean {
  if (env.NODE_ENV === 'test') return true;
  // Health checks must never consume the shared API quota.
  return req.originalUrl.split('?')[0] === '/api/health';
}

/** Global API limiter: 300 requests per 15 minutes per client IP. */
export const apiRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: shouldSkip,
  handler: handleRateLimited,
});

/** Stricter limiter for authentication endpoints (mounted from Milestone 2). */
export const authRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  handler: handleRateLimited,
});

/** Upload rate limiter for statement imports: 30 uploads per 15 minutes per IP. */
export const importRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  handler: handleRateLimited,
});
