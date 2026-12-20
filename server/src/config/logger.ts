import pino from 'pino';
import { env } from './env';

/**
 * Structured JSON logger. Financial payloads, credentials, cookies, and tokens
 * must never be logged; redaction rules below are a safety net, not a license
 * to log sensitive fields.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'finsathi-api', env: env.NODE_ENV },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      '*.password',
      'token',
      '*.token',
    ],
    censor: '[redacted]',
  },
});
