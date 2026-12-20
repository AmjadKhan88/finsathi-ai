import type { Types } from 'mongoose';
import { RefreshToken } from '../models/RefreshToken';
import { User } from '../models/User';
import { Workspace } from '../models/Workspace';
import type { LoginInput, RegisterInput } from '../validators/auth.validators';
import { AppError } from '../utils/AppError';
import { hashPassword, verifyPassword } from '../utils/password';
import { serializeUser, type SerializedUser } from '../utils/serializers';
import {
  generateRefreshToken,
  hashRefreshToken,
  newTokenFamilyId,
  signAccessToken,
} from '../utils/tokens';

/**
 * Valid bcrypt hash (cost 12) of a random throwaway string. Unknown-email
 * logins verify against it so they spend the same CPU time as wrong-password
 * logins and cannot be used to enumerate accounts by timing.
 */
const DUMMY_PASSWORD_HASH = '$2b$12$Vu3THGSyihabf4LbB.aiUOpD9foCfOwSWswtbiB4ODfs5RG.wG7Re';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';
const INVALID_REFRESH_MESSAGE = 'Refresh token is invalid or expired.';
const PERSONAL_WORKSPACE_NAME = 'Personal';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface AuthResult extends SessionTokens {
  user: SerializedUser;
  defaultWorkspaceId: string | null;
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

/** Creates a refresh-token row and a signed access token for one session/family. */
async function issueSession(
  userId: Types.ObjectId,
  familyId: string = newTokenFamilyId(),
): Promise<SessionTokens> {
  const refresh = generateRefreshToken();
  await RefreshToken.create({
    userId,
    familyId,
    tokenHash: refresh.tokenHash,
    expiresAt: refresh.expiresAt,
  });
  return {
    accessToken: signAccessToken(String(userId)),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
  };
}

async function findDefaultWorkspaceId(userId: Types.ObjectId): Promise<string | null> {
  const workspace =
    (await Workspace.findOne({ ownerId: userId, type: 'personal' }).sort({ createdAt: 1 })) ??
    (await Workspace.findOne({ ownerId: userId }).sort({ createdAt: 1 }));
  return workspace ? String(workspace._id) : null;
}

/** Revokes every refresh token in a login-session family. */
export async function revokeTokenFamily(familyId: string): Promise<void> {
  await RefreshToken.updateMany(
    { familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

/**
 * Registers a new account, creates its default Personal workspace (PKR), and
 * starts a session. Registration is not transactional (standalone MongoDB has
 * no multi-document transactions), so failures after the user insert are
 * compensated by deleting the partially created records.
 */
export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const existing = await User.exists({ email: input.email });
  if (existing) {
    throw AppError.conflict('An account with this email already exists.');
  }

  const passwordHash = await hashPassword(input.password);

  let user;
  try {
    user = await User.create({ name: input.name, email: input.email, passwordHash });
  } catch (error) {
    // Covers two simultaneous registrations for the same email.
    if (isDuplicateKeyError(error)) {
      throw AppError.conflict('An account with this email already exists.');
    }
    throw error;
  }

  try {
    const workspace = await Workspace.create({
      ownerId: user._id,
      name: PERSONAL_WORKSPACE_NAME,
      type: 'personal',
      currency: 'PKR',
    });
    const session = await issueSession(user._id);

    return {
      user: serializeUser(user),
      defaultWorkspaceId: String(workspace._id),
      ...session,
    };
  } catch (error) {
    await Promise.allSettled([
      RefreshToken.deleteMany({ userId: user._id }),
      Workspace.deleteMany({ ownerId: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);
    throw error;
  }
}

/** Verifies credentials and starts a new refresh-token family. */
export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');

  if (!user) {
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    throw AppError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw AppError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
  }

  const [defaultWorkspaceId, session] = await Promise.all([
    findDefaultWorkspaceId(user._id),
    issueSession(user._id),
  ]);

  return {
    user: serializeUser(user),
    defaultWorkspaceId,
    ...session,
  };
}

/**
 * Rotates a refresh token.
 *
 * - A missing, unknown, or expired token is rejected with 401.
 * - Tokens are single-use: the presented token is claimed atomically before a
 *   replacement in the same family is issued.
 * - Presenting an already-revoked token is treated as token reuse (theft or a
 *   replay after logout/rotation): the entire family is revoked so no token
 *   descended from it can be used again.
 */
export async function rotateRefreshToken(rawToken: string | null): Promise<SessionTokens> {
  if (!rawToken) {
    throw AppError.unauthorized('Refresh token is missing.');
  }

  const tokenHash = hashRefreshToken(rawToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored) {
    throw AppError.unauthorized(INVALID_REFRESH_MESSAGE);
  }

  if (stored.revokedAt !== null) {
    await revokeTokenFamily(stored.familyId);
    throw AppError.unauthorized(INVALID_REFRESH_MESSAGE);
  }

  const now = new Date();
  if (stored.expiresAt.getTime() <= now.getTime()) {
    await RefreshToken.updateOne({ _id: stored._id, revokedAt: null }, { $set: { revokedAt: now } });
    throw AppError.unauthorized(INVALID_REFRESH_MESSAGE);
  }

  // Single-use claim: only one concurrent request can rotate this token.
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revokedAt: null },
    { $set: { revokedAt: now } },
  );

  if (!claimed) {
    await revokeTokenFamily(stored.familyId);
    throw AppError.unauthorized(INVALID_REFRESH_MESSAGE);
  }

  const user = await User.findById(stored.userId);
  if (!user) {
    await revokeTokenFamily(stored.familyId);
    throw AppError.unauthorized(INVALID_REFRESH_MESSAGE);
  }

  return issueSession(user._id, stored.familyId);
}

/**
 * Ends the session that owns the presented refresh token by revoking its whole
 * family. Idempotent: logging out with no or an unknown cookie still succeeds.
 */
export async function logoutSession(rawToken: string | null): Promise<void> {
  if (!rawToken) return;

  const stored = await RefreshToken.findOne({ tokenHash: hashRefreshToken(rawToken) });
  if (stored) {
    await revokeTokenFamily(stored.familyId);
  }
}

/** Loads the authenticated user's public profile. */
export async function getCurrentUser(userId: string): Promise<SerializedUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw AppError.unauthorized('Authentication is required.');
  }
  return serializeUser(user);
}
