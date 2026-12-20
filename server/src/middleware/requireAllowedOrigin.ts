import type { RequestHandler } from 'express';
import { getAllowedOrigins } from '../config/cors';
import { AppError } from '../utils/AppError';

/**
 * CSRF defense for cookie-authenticated auth routes (`/refresh`, `/logout`).
 *
 * Browsers always attach an `Origin` header to cross-site POST requests. When
 * the header is present it must exactly match one of the CLIENT_ORIGIN
 * allowlist entries; anything else is rejected with 403. Non-browser clients
 * (curl, server-to-server) send no Origin and are unaffected — the refresh
 * cookie is still required and HttpOnly.
 */
export const requireAllowedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.headers.origin;

  if (origin === undefined) {
    next();
    return;
  }

  if (getAllowedOrigins().includes(origin)) {
    next();
    return;
  }

  next(new AppError(403, 'FORBIDDEN', 'Requests from this origin are not allowed.'));
};
