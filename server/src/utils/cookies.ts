import type { CookieOptions, Response } from 'express';
import { env } from '../config/env';

/**
 * Refresh-token cookie helpers.
 *
 * The refresh token lives in an HttpOnly cookie scoped to `/api/auth`, so
 * JavaScript can never read it and it is only sent to the refresh/logout
 * routes. Production uses `Secure; SameSite=None` (cross-site frontend and API
 * on different sites); development/test use `SameSite=Lax` over HTTP.
 */
export const REFRESH_TOKEN_COOKIE = 'finsathi_refresh';

function baseCookieOptions(): CookieOptions {
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/api/auth',
  };
}

export function setRefreshTokenCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(REFRESH_TOKEN_COOKIE, token, { ...baseCookieOptions(), expires: expiresAt });
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE, baseCookieOptions());
}

/** Safely reads the refresh token from parsed cookies. */
export function readRefreshTokenCookie(cookies: unknown): string | null {
  if (typeof cookies !== 'object' || cookies === null) return null;
  const value = (cookies as Record<string, unknown>)[REFRESH_TOKEN_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : null;
}
