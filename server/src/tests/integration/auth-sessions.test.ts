import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { RefreshToken, User } from '../../models';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

const app = createApp();

const validUser = {
  name: 'Sana Malik',
  email: 'sana@example.com',
  password: 'FinSathi123',
};

function getRefreshCookie(response: request.Response): string | undefined {
  const header = response.headers['set-cookie'];
  const cookies = !header ? [] : Array.isArray(header) ? header : [header];
  return cookies.find((cookie) => cookie.startsWith('finsathi_refresh='));
}

function cookiePair(setCookie: string | undefined): string {
  return (setCookie ?? '').split(';')[0] ?? '';
}

function isClearedCookie(setCookie: string | undefined): boolean {
  if (!setCookie) return false;
  return (
    setCookie.startsWith('finsathi_refresh=;') &&
    /expires=thu, 01 jan 1970|max-age=0/i.test(setCookie)
  );
}

async function register(): Promise<{ cookie: string; userId: string }> {
  const response = await request(app).post('/api/auth/register').send(validUser).expect(201);
  const setCookie = getRefreshCookie(response);
  expect(setCookie).toBeDefined();
  return { cookie: cookiePair(setCookie), userId: response.body.data.user.id as string };
}

beforeAll(async () => {
  await connectTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await clearTestDatabase();
});

describe('POST /api/auth/refresh', () => {
  it('rotates the refresh token and returns a usable access token', async () => {
    const { cookie: originalCookie } = await register();

    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', originalCookie);

    expect(refresh.status).toBe(200);
    expect(refresh.body.success).toBe(true);
    expect(typeof refresh.body.data.accessToken).toBe('string');
    expect(refresh.body.data.accessToken.split('.')).toHaveLength(3);

    const newSetCookie = getRefreshCookie(refresh);
    expect(newSetCookie).toBeDefined();
    expect(newSetCookie).toMatch(/HttpOnly/i);
    expect(newSetCookie).toMatch(/Path=\/api\/auth/);
    const rotatedCookie = cookiePair(newSetCookie);
    expect(rotatedCookie).not.toBe(originalCookie);

    // The old token is revoked, the replacement is active in the same family.
    const tokens = await RefreshToken.find().sort({ createdAt: 1, _id: 1 });
    expect(tokens).toHaveLength(2);
    expect(tokens[0]?.revokedAt).toBeInstanceOf(Date);
    expect(tokens[1]?.revokedAt).toBeNull();
    expect(tokens[0]?.familyId).toBe(tokens[1]?.familyId);

    // The fresh access token authenticates protected routes.
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${refresh.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(validUser.email);
  });

  it('treats reuse of a rotated token as theft and revokes the whole family', async () => {
    const { cookie: originalCookie, userId } = await register();

    const firstRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie)
      .expect(200);
    const rotatedCookie = cookiePair(getRefreshCookie(firstRefresh));

    // Replaying the already-rotated token fails and clears the cookie.
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', originalCookie);
    expect(replay.status).toBe(401);
    expect(replay.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED' },
    });
    expect(isClearedCookie(getRefreshCookie(replay))).toBe(true);

    // The legitimate replacement is now revoked too.
    const afterReplay = await request(app).post('/api/auth/refresh').set('Cookie', rotatedCookie);
    expect(afterReplay.status).toBe(401);

    const tokens = await RefreshToken.find({ userId });
    expect(tokens).toHaveLength(2);
    expect(tokens.every((token) => token.revokedAt instanceof Date)).toBe(true);

    // A brand-new login still works (only the compromised family was revoked).
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });
    expect(login.status).toBe(200);
  });

  it('rejects a missing, unknown, or malformed refresh cookie and clears it', async () => {
    const missing = await request(app).post('/api/auth/refresh');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');
    expect(isClearedCookie(getRefreshCookie(missing))).toBe(true);

    const unknown = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', 'finsathi_refresh=not-a-real-token');
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('UNAUTHORIZED');
    expect(isClearedCookie(getRefreshCookie(unknown))).toBe(true);
  });

  it('rejects an expired refresh token even before the TTL monitor removes it', async () => {
    const { cookie } = await register();

    await RefreshToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 60_000) } });

    const response = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(isClearedCookie(getRefreshCookie(response))).toBe(true);

    const tokens = await RefreshToken.find();
    expect(tokens.every((token) => token.revokedAt instanceof Date)).toBe(true);
  });

  it('rejects a refresh token whose user was deleted', async () => {
    const { cookie, userId } = await register();
    await User.deleteOne({ _id: userId });

    const response = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(response.status).toBe(401);

    const tokens = await RefreshToken.find({ userId });
    expect(tokens.every((token) => token.revokedAt instanceof Date)).toBe(true);
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the session, clears the cookie, and returns 204', async () => {
    const { cookie } = await register();

    const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);

    expect(logout.status).toBe(204);
    expect(logout.text).toBe('');
    expect(isClearedCookie(getRefreshCookie(logout))).toBe(true);

    const tokens = await RefreshToken.find();
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.revokedAt).toBeInstanceOf(Date);

    // The logged-out refresh token cannot be reused (and is not rotated).
    const refresh = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(refresh.status).toBe(401);
  });

  it('is idempotent without a cookie or with an unknown cookie', async () => {
    const withoutCookie = await request(app).post('/api/auth/logout');
    expect(withoutCookie.status).toBe(204);
    expect(isClearedCookie(getRefreshCookie(withoutCookie))).toBe(true);

    const unknownCookie = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', 'finsathi_refresh=unknown-token');
    expect(unknownCookie.status).toBe(204);
  });

  it('only revokes the session that logs out', async () => {
    const { cookie: sessionA } = await register();

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password })
      .expect(200);
    const sessionB = cookiePair(getRefreshCookie(login));
    expect(sessionB).not.toBe(sessionA);

    await request(app).post('/api/auth/logout').set('Cookie', sessionB).expect(204);

    const refreshB = await request(app).post('/api/auth/refresh').set('Cookie', sessionB);
    expect(refreshB.status).toBe(401);

    const refreshA = await request(app).post('/api/auth/refresh').set('Cookie', sessionA);
    expect(refreshA.status).toBe(200);
  });

  it('validates the Origin header on cookie-authenticated routes', async () => {
    const { cookie } = await register();
    const evilOrigin = 'https://evil.example';

    const refresh = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', evilOrigin)
      .set('Cookie', cookie);
    expect(refresh.status).toBe(403);
    expect(refresh.body).toMatchObject({ success: false, error: { code: 'FORBIDDEN' } });

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Origin', evilOrigin)
      .set('Cookie', cookie);
    expect(logout.status).toBe(403);

    // The rejected requests did not rotate or revoke anything.
    const tokens = await RefreshToken.find();
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.revokedAt).toBeNull();

    // The allowlisted origin succeeds.
    const allowed = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', cookie);
    expect(allowed.status).toBe(200);
  });

  it('revokes a rotated token when logging out with the current cookie', async () => {
    const { cookie: originalCookie } = await register();

    const refresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', originalCookie)
      .expect(200);
    const rotatedCookie = cookiePair(getRefreshCookie(refresh));

    await request(app).post('/api/auth/logout').set('Cookie', rotatedCookie).expect(204);

    const afterLogout = await request(app).post('/api/auth/refresh').set('Cookie', rotatedCookie);
    expect(afterLogout.status).toBe(401);

    const tokens = await RefreshToken.find();
    expect(tokens.every((token) => token.revokedAt instanceof Date)).toBe(true);
  });
});
