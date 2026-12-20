import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { defineModel } from './defineModel';

/**
 * Hashed refresh token. One document per issued token:
 * - `tokenHash` is the SHA-256 of the opaque cookie value (the raw token is never stored).
 * - Every rotation of a login session shares a `familyId`. If a revoked token is
 *   presented again (reuse / theft), the whole family is revoked.
 * - `expiresAt` has a TTL index so MongoDB cleans up expired rows automatically;
 *   the service also checks expiry explicitly because the TTL monitor runs periodically.
 */
export interface RefreshTokenAttributes {
  userId: Types.ObjectId;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RefreshTokenDocument = HydratedDocument<RefreshTokenAttributes>;

const refreshTokenSchema = new Schema<RefreshTokenAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    familyId: {
      type: String,
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true, versionKey: false },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ userId: 1, revokedAt: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = defineModel<RefreshTokenAttributes>(
  'RefreshToken',
  refreshTokenSchema,
);
