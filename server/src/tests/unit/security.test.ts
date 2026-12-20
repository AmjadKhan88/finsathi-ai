import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { env } from '../../config/env';
import { hashPassword, PASSWORD_HASH_ROUNDS, verifyPassword } from '../../utils/password';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  ACCESS_TOKEN_TYPE,
  generateRefreshToken,
  hashRefreshToken,
  newTokenFamilyId,
  signAccessToken,
  verifyAccessToken,
} from '../../utils/tokens';

const USER_ID = '6750a1b2c3d4e5f6a7b8c9d0';

describe('password hashing', () => {
  it('hashes with bcrypt cost 12 and verifies only the original password', async () => {
    expect(PASSWORD_HASH_ROUNDS).toBe(12);

    const hash = await hashPassword('FinSathi123');
    expect(hash).not.toBe('FinSathi123');
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword('FinSathi123', hash)).toBe(true);
    expect(await verifyPassword('FinSathi124', hash)).toBe(false);
  });

  it('uses a random salt so identical passwords produce different hashes', async () => {
    const [first, second] = await Promise.all([hashPassword('SamePassword1'), hashPassword('SamePassword1')]);
    expect(first).not.toBe(second);
    expect(await verifyPassword('SamePassword1', first)).toBe(true);
    expect(await verifyPassword('SamePassword1', second)).toBe(true);
  });
});

describe('access tokens', () => {
  it('round-trips the user id with the expected claims', () => {
    const token = signAccessToken(USER_ID);
    expect(token.split('.')).toHaveLength(3);
    expect(verifyAccessToken(token)).toEqual({ userId: USER_ID });

    const decoded = jwt.decode(token) as Record<string, unknown>;
    expect(decoded.sub).toBe(USER_ID);
    expect(decoded.typ).toBe(ACCESS_TOKEN_TYPE);
    expect(decoded.iss).toBe(ACCESS_TOKEN_ISSUER);
    expect(decoded.aud).toBe(ACCESS_TOKEN_AUDIENCE);
    expect(typeof decoded.exp).toBe('number');
  });

  it('rejects tampered, expired, and wrongly typed tokens', () => {
    const token = signAccessToken(USER_ID);
    const [header, payload, signature] = token.split('.');
    const tampered = `${header}.${payload}.${signature?.slice(0, -2)}xx`;
    expect(() => verifyAccessToken(tampered)).toThrow();


    const expired = jwt.sign({ typ: ACCESS_TOKEN_TYPE }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: -1,
    });
    expect(() => verifyAccessToken(expired)).toThrow();

    const wrongType = jwt.sign({ typ: 'refresh' }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: 300,
    });
    expect(() => verifyAccessToken(wrongType)).toThrow();
  });
});

describe('refresh tokens', () => {
  it('generates opaque random tokens and stores only their SHA-256 hash', () => {
    const before = Date.now();
    const generated = generateRefreshToken();
    const after = Date.now();

    expect(generated.token.length).toBeGreaterThanOrEqual(60);
    expect(generated.token).not.toContain('.');
    expect(generated.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(generated.tokenHash).toBe(hashRefreshToken(generated.token));
    expect(generated.tokenHash).not.toBe(generated.token);

    const expectedTtlMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
    expect(generated.expiresAt.getTime()).toBeGreaterThanOrEqual(before + expectedTtlMs);
    expect(generated.expiresAt.getTime()).toBeLessThanOrEqual(after + expectedTtlMs);

    const second = generateRefreshToken();
    expect(second.token).not.toBe(generated.token);
    expect(second.tokenHash).not.toBe(generated.tokenHash);
  });

  it('creates unique family identifiers', () => {
    const ids = new Set(Array.from({ length: 20 }, () => newTokenFamilyId()));
    expect(ids.size).toBe(20);
  });
});
