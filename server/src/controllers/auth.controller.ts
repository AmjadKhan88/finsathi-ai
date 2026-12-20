import type { Request, Response } from 'express';
import {
  getCurrentUser,
  loginUser,
  logoutSession,
  registerUser,
  rotateRefreshToken,
} from '../services/auth.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import {
  clearRefreshTokenCookie,
  readRefreshTokenCookie,
  setRefreshTokenCookie,
} from '../utils/cookies';
import type { LoginInput, RegisterInput } from '../validators/auth.validators';

/**
 * POST /api/auth/register
 * Creates the account + personal workspace, sets the refresh cookie, and
 * returns the public profile, a short-lived access token, and the default
 * workspace id.
 */
export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerUser(req.body as RegisterInput);

  setRefreshTokenCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
  sendSuccess(
    res,
    {
      user: result.user,
      accessToken: result.accessToken,
      defaultWorkspaceId: result.defaultWorkspaceId,
    },
    201,
  );
});

/** POST /api/auth/login — verifies credentials and starts a new session. */
export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginUser(req.body as LoginInput);

  setRefreshTokenCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
  sendSuccess(res, {
    user: result.user,
    accessToken: result.accessToken,
    defaultWorkspaceId: result.defaultWorkspaceId,
  });
});

/**
 * POST /api/auth/refresh — rotates the HttpOnly refresh cookie and returns a
 * fresh access token. Any failure clears the stale cookie.
 */
export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const rawToken = readRefreshTokenCookie(req.cookies);

  try {
    const session = await rotateRefreshToken(rawToken);
    setRefreshTokenCookie(res, session.refreshToken, session.refreshTokenExpiresAt);
    sendSuccess(res, { accessToken: session.accessToken });
  } catch (error) {
    clearRefreshTokenCookie(res);
    throw error;
  }
});

/** POST /api/auth/logout — revokes the session family, clears the cookie, 204. */
export const logout = asyncHandler(async (req: Request, res: Response) => {
  await logoutSession(readRefreshTokenCookie(req.cookies));
  clearRefreshTokenCookie(res);
  res.status(204).end();
});

/** GET /api/auth/me — public profile of the authenticated user. */
export const me = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.auth?.userId;
  if (!userId) {
    throw AppError.unauthorized('Authentication is required.');
  }

  const user = await getCurrentUser(userId);
  sendSuccess(res, { user });
});
