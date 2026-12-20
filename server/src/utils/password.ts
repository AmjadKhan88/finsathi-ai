import bcrypt from 'bcryptjs';

/**
 * bcrypt work factor for password hashes. Cost 12 is the project baseline:
 * strong enough for production while remaining pure-JS (no native build).
 */
export const PASSWORD_HASH_ROUNDS = 12;

/** Hashes a plaintext password with bcrypt (a fresh random salt per call). */
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, PASSWORD_HASH_ROUNDS);
}

/** Constant-time comparison of a plaintext password against a bcrypt hash. */
export function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}
