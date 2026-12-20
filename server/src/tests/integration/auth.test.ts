import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { RefreshToken, User, Workspace } from '../../models';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

const app = createApp();

const validUser = {
  name: 'Ayesha Khan',
  email: 'ayesha@example.com',
  password: 'FinSathi123',
};

function setCookieHeaders(response: request.Response): string[] {
  const header = response.headers['set-cookie'];
  if (!header) return [];
  return Array.isArray(header) ? header : [header];
}

function findRefreshCookie(response: request.Response): string | undefined {
  return setCookieHeaders(response).find((cookie) => cookie.startsWith('finsathi_refresh='));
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

describe('POST /api/auth/register', () => {
  it('creates the user, hashes the password, creates a Personal workspace, and sets a refresh cookie', async () => {
    const response = await request(app).post('/api/auth/register').send(validUser);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    const { user, accessToken, defaultWorkspaceId } = response.body.data;
    expect(user).toMatchObject({ name: 'Ayesha Khan', email: 'ayesha@example.com' });
    expect(user.id).toMatch(/^[a-f0-9]{24}$/);
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('password');
    expect(typeof accessToken).toBe('string');
    expect(accessToken.split('.')).toHaveLength(3);
    expect(defaultWorkspaceId).toMatch(/^[a-f0-9]{24}$/);

    // Refresh token: HttpOnly cookie scoped to the auth routes.
    const refreshCookie = findRefreshCookie(response);
    expect(refreshCookie).toBeDefined();
    expect(refreshCookie).toMatch(/HttpOnly/i);
    expect(refreshCookie).toMatch(/Path=\/api\/auth/);
    expect(refreshCookie).toMatch(/SameSite=Lax/i);
    expect(refreshCookie).not.toMatch(/;\s*Secure/i);

    // Password is stored only as a bcrypt hash (cost 12) and never echoed back.
    const storedUser = await User.findById(user.id).select('+passwordHash');
    expect(storedUser).not.toBeNull();
    expect(storedUser?.passwordHash).not.toBe(validUser.password);
    expect(storedUser?.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(JSON.stringify(response.body)).not.toContain(String(storedUser?.passwordHash));

    const workspace = await Workspace.findById(defaultWorkspaceId);
    expect(workspace).not.toBeNull();
    expect(String(workspace?.ownerId)).toBe(user.id);
    expect(workspace).toMatchObject({ name: 'Personal', type: 'personal', currency: 'PKR' });

    // A hashed refresh token record was stored (the raw cookie value never is).
    const tokenRecord = await RefreshToken.findOne({ userId: user.id });
    expect(tokenRecord).not.toBeNull();
    const rawToken = refreshCookie?.split(';')[0]?.split('=')[1];
    expect(rawToken).toBeTruthy();
    expect(tokenRecord?.tokenHash).not.toBe(rawToken);
    expect(tokenRecord?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('normalizes email casing and whitespace', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, name: '  Bilal Ahmed  ', email: '  BILAL@Example.COM  ' });

    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({ name: 'Bilal Ahmed', email: 'bilal@example.com' });
    expect(await User.countDocuments()).toBe(1);
  });

  it('rejects duplicate emails regardless of casing or surrounding spaces', async () => {
    await request(app).post('/api/auth/register').send(validUser).expect(201);

    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, name: 'Another Person', email: '  AYESHA@Example.com ' });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({
      success: false,
      error: { code: 'CONFLICT' },
    });
    expect(duplicate.body.error.message).toMatch(/already exists/i);
    expect(await User.countDocuments()).toBe(1);
    expect(await Workspace.countDocuments()).toBe(1);
    expect(await RefreshToken.countDocuments()).toBe(1);
  });

  it('validates name, email, and password with field-level details', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
    const paths = (response.body.error.details as { path: string }[]).map((d) => d.path);
    expect(paths).toContain('name');
    expect(paths).toContain('email');
    expect(paths).toContain('password');
    expect(await User.countDocuments()).toBe(0);
  });

  it('requires a password with at least 8 characters, one letter, and one number', async () => {
    const weakPasswords = ['Ab1', 'abcdefgh', '12345678', 'a'.repeat(129)];
    for (const password of weakPasswords) {
      const response = await request(app)
        .post('/api/auth/register')
        .send({ ...validUser, password });
      expect(response.status).toBe(400);
      const paths = (response.body.error.details as { path: string }[]).map((d) => d.path);
      expect(paths).toContain('password');
    }
    expect(await User.countDocuments()).toBe(0);
  });

  it('rejects unexpected fields such as role or passwordHash', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, role: 'admin', passwordHash: 'injected' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(validUser).expect(201);
  });

  it('logs in with correct credentials and returns a fresh session', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: '  AYESHA@example.com ', password: validUser.password });

    expect(login.status).toBe(200);
    expect(login.body.success).toBe(true);
    expect(login.body.data.user).toMatchObject({
      name: validUser.name,
      email: validUser.email,
    });
    expect(login.body.data.user).not.toHaveProperty('passwordHash');
    expect(typeof login.body.data.accessToken).toBe('string');
    expect(login.body.data.accessToken.split('.')).toHaveLength(3);
    expect(login.body.data.defaultWorkspaceId).toMatch(/^[a-f0-9]{24}$/);
    expect(findRefreshCookie(login)).toBeDefined();
    expect(JSON.stringify(login.body)).not.toContain('passwordHash');
  });

  it('rejects a wrong password with 401 and no session cookie', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'WrongPass123' });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid email or password.' },
    });
    expect(findRefreshCookie(response)).toBeUndefined();
  });

  it('rejects an unknown email with the same message as a wrong password', async () => {
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'WrongPass123' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'WrongPass123' });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error).toEqual(wrongPassword.body.error);
    expect(findRefreshCookie(unknownEmail)).toBeUndefined();
  });

  it('validates the request body', async () => {
    const response = await request(app).post('/api/auth/login').send({ email: 'bad', password: '' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates an independent token family for every login', async () => {
    await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password })
      .expect(200);

    const tokens = await RefreshToken.find();
    // 1 from registration + 1 from the login above.
    expect(tokens).toHaveLength(2);
    expect(tokens[0]?.familyId).not.toBe(tokens[1]?.familyId);
  });
});

describe('GET /api/auth/me', () => {
  async function registerAndGetToken(): Promise<{ accessToken: string; userId: string }> {
    const response = await request(app).post('/api/auth/register').send(validUser).expect(201);
    return {
      accessToken: response.body.data.accessToken as string,
      userId: response.body.data.user.id as string,
    };
  }

  it('returns the authenticated profile without sensitive fields', async () => {
    const { accessToken, userId } = await registerAndGetToken();

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        user: {
          id: userId,
          name: validUser.name,
          email: validUser.email,
        },
      },
    });
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('rejects requests without a valid Bearer token', async () => {
    const cases = [
      {},
      { Authorization: '' },
      { Authorization: 'Basic dXNlcjpwYXNz' },
      { Authorization: 'Bearer' },
      { Authorization: 'Bearer not-a-jwt' },
      { Authorization: 'Bearer a.b.c' },
    ];

    for (const headers of cases) {
      const response = await request(app).get('/api/auth/me').set(headers);
      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED' },
      });
    }
  });

  it('rejects tampered and expired access tokens', async () => {
    const { accessToken, userId } = await registerAndGetToken();

    // Tamper with the payload segment.
    const [header, payload, signature] = accessToken.split('.');
    const tampered = `${header}.${payload?.slice(0, -2)}xx.${signature}`;
    const tamperedResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tampered}`);
    expect(tamperedResponse.status).toBe(401);

    // Expired token with an otherwise valid shape and signature.
    const jwt = (await import('jsonwebtoken')).default;
    const { env } = await import('../../config/env');
    const { ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER, ACCESS_TOKEN_TYPE } = await import(
      '../../utils/tokens'
    );
    const expired = jwt.sign({ typ: ACCESS_TOKEN_TYPE }, env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: -60,
    });
    const expiredResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(expiredResponse.status).toBe(401);

    // Token signed with the wrong secret.
    const forged = jwt.sign({ typ: ACCESS_TOKEN_TYPE }, 'x'.repeat(64), {
      algorithm: 'HS256',
      subject: userId,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: 900,
    });
    const forgedResponse = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${forged}`);
    expect(forgedResponse.status).toBe(401);
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const { accessToken, userId } = await registerAndGetToken();
    await User.deleteOne({ _id: userId });

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });
});
