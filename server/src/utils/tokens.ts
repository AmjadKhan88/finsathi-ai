import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

/**
 * Short-lived access tokens (JWT, HS256 pinned) and opaque refresh tokens.
 *
 * - Access tokens carry only the user id (`sub`) and a `typ: 'access'` claim;
 *   issuer and audience are verified to prevent token confusion across services.
 * - Refresh tokens are 384-bit random strings. Only their SHA-256 hash is
 *   stored, so a database leak does not expose usable session tokens.
 */

export const ACCESS_TOKEN_ISSUER = 'finsathi-ai';
export const ACCESS_TOKEN_AUDIENCE = 'finsathi-client';
export const ACCESS_TOKEN_TYPE = 'access';

const ACCESS_TOKEN_ALGORITHM = 'HS256' as const;
const SECONDS_PER_MINUTE = 60;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const REFRESH_TOKEN_BYTES = 48;

export interface AccessTokenPayload {
  userId: string;
}

export interface GeneratedRefreshToken {
  token: string;
  tokenHash: string;
  expiresAt: Date;
}

/** Signs a short-lived access token for the given user. */
export function signAccessToken(userId: string): string {
  return jwt.sign({ typ: ACCESS_TOKEN_TYPE }, env.JWT_ACCESS_SECRET, {
    algorithm: ACCESS_TOKEN_ALGORITHM,
    subject: userId,
    issuer: ACCESS_TOKEN_ISSUER,
    audience: ACCESS_TOKEN_AUDIENCE,
    expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * SECONDS_PER_MINUTE,
  });
}

/**
 * Verifies signature, algorithm, issuer, audience, and expiry, then checks the
 * token-type claim. Throws on any failure so callers map it to a 401.
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: [ACCESS_TOKEN_ALGORITHM],
    issuer: ACCESS_TOKEN_ISSUER,
    audience: ACCESS_TOKEN_AUDIENCE,
  });

  if (
    typeof decoded === 'string' ||
    decoded.typ !== ACCESS_TOKEN_TYPE ||
    typeof decoded.sub !== 'string' ||
    decoded.sub.length === 0
  ) {
    throw new Error('Access token payload is invalid.');
  }

  return { userId: decoded.sub };
}

/** Deterministic SHA-256 hash used to store and look up refresh tokens. */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Random identifier that groups every rotated token belonging to one login session. */
export function newTokenFamilyId(): string {
  return randomUUID();
}

/** Creates a new opaque refresh token together with its stored hash and expiry. */
export function generateRefreshToken(now: Date = new Date()): GeneratedRefreshToken {
  const token = randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
  const expiresAt = new Date(now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * MILLISECONDS_PER_DAY);
  return { token, tokenHash: hashRefreshToken(token), expiresAt };
}
