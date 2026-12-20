import type { RequestHandler } from 'express';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/tokens';

export interface AuthContext {
  userId: string;
}

function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

/**
 * Protects private routes. Requires `Authorization: Bearer <accessToken>`,
 * verifies the JWT (signature, algorithm, issuer, audience, expiry, type), and
 * confirms the user still exists. On success attaches `req.auth.userId`.
 * Every failure returns the same 401 envelope so token details never leak.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw AppError.unauthorized('Authentication is required.');
    }

    let userId: string;
    try {
      userId = verifyAccessToken(token).userId;
    } catch {
      throw AppError.unauthorized('Invalid or expired access token.');
    }

    if (!mongoose.isValidObjectId(userId)) {
      throw AppError.unauthorized('Invalid or expired access token.');
    }

    const exists = await User.exists({ _id: userId });
    if (!exists) {
      throw AppError.unauthorized('Invalid or expired access token.');
    }

    req.auth = { userId };
    next();
  } catch (error) {
    next(error);
  }
};
