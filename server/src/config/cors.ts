import type { CorsOptions } from 'cors';
import { env } from './env';

const allowedOrigins = new Set(env.CLIENT_ORIGIN);

/**
 * CORS is restricted to the exact origins listed in CLIENT_ORIGIN.
 *
 * Requests without an Origin header (curl, health checks, server-to-server)
 * are not CORS requests and pass through. Unknown browser origins receive no
 * CORS headers, so browsers block the response without the API throwing a 500.
 */
export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (!origin) {
      callback(null, true);
      return;
    }
    callback(null, allowedOrigins.has(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy', 'Retry-After'],
  maxAge: 600,
};

export function getAllowedOrigins(): readonly string[] {
  return [...allowedOrigins];
}
