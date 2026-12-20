import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { Workspace } from '../../models';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

const app = createApp();

const userA = { name: 'Ayesha Khan', email: 'ayesha@example.com', password: 'FinSathi123' };
const userB = { name: 'Bilal Ahmed', email: 'bilal@example.com', password: 'FinSathi123' };

const MISSING_WORKSPACE_ID = '0123456789abcdef01234567';

interface RegisteredUser {
  accessToken: string;
  userId: string;
  personalWorkspaceId: string;
}

async function registerUser(user: typeof userA = userA): Promise<RegisteredUser> {
  const response = await request(app).post('/api/auth/register').send(user).expect(201);
  return {
    accessToken: response.body.data.accessToken as string,
    userId: response.body.data.user.id as string,
    personalWorkspaceId: response.body.data.defaultWorkspaceId as string,
  };
}

function authorization(accessToken: string): { Authorization: string } {
  return { Authorization: `Bearer ${accessToken}` };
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

describe('workspace routes require authentication', () => {
  it('rejects every workspace endpoint without a valid access token', async () => {
    const requests = [
      request(app).get('/api/workspaces'),
      request(app).post('/api/workspaces').send({ name: 'Karobar', type: 'business' }),
      request(app).get(`/api/workspaces/${MISSING_WORKSPACE_ID}`),
      request(app).put(`/api/workspaces/${MISSING_WORKSPACE_ID}`).send({ name: 'Renamed' }),
    ];

    for (const pending of requests) {
      const response = await pending;
      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED' },
      });
    }

    const invalidToken = await request(app)
      .get('/api/workspaces')
      .set(authorization('not-a-valid-token'));
    expect(invalidToken.status).toBe(401);
    expect(await Workspace.countDocuments()).toBe(0);
  });
});

describe('personal workspace provisioning', () => {
  it('creates a Personal PKR workspace at registration and lists it for its owner', async () => {
    const user = await registerUser();

    const list = await request(app)
      .get('/api/workspaces')
      .set(authorization(user.accessToken));

    expect(list.status).toBe(200);
    expect(list.body.success).toBe(true);
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.items[0]).toMatchObject({
      id: user.personalWorkspaceId,
      name: 'Personal',
      type: 'personal',
      currency: 'PKR',
    });
    expect(typeof list.body.data.items[0].createdAt).toBe('string');

    const stored = await Workspace.findById(user.personalWorkspaceId);
    expect(String(stored?.ownerId)).toBe(user.userId);
  });

  it('rejects creating a second personal workspace', async () => {
    const user = await registerUser();

    const response = await request(app)
      .post('/api/workspaces')
      .set(authorization(user.accessToken))
      .send({ name: 'My Other Personal', type: 'personal' });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'CONFLICT' },
    });
    expect(response.body.error.message).toMatch(/personal workspace/i);
    expect(await Workspace.countDocuments({ ownerId: user.userId })).toBe(1);
  });
});

describe('POST /api/workspaces', () => {
  it('creates business workspaces in PKR, defaulting to type business', async () => {
    const user = await registerUser();

    const explicit = await request(app)
      .post('/api/workspaces')
      .set(authorization(user.accessToken))
      .send({ name: 'Karobar Traders', type: 'business' });
    expect(explicit.status).toBe(201);
    expect(explicit.body.data.workspace).toMatchObject({
      name: 'Karobar Traders',
      type: 'business',
      currency: 'PKR',
    });
    expect(explicit.body.data.workspace.id).toMatch(/^[a-f0-9]{24}$/);

    const defaulted = await request(app)
      .post('/api/workspaces')
      .set(authorization(user.accessToken))
      .send({ name: 'Freelance Studio' });
    expect(defaulted.status).toBe(201);
    expect(defaulted.body.data.workspace).toMatchObject({
      name: 'Freelance Studio',
      type: 'business',
      currency: 'PKR',
    });

    const stored = await Workspace.findById(explicit.body.data.workspace.id);
    expect(String(stored?.ownerId)).toBe(user.userId);

    const list = await request(app)
      .get('/api/workspaces')
      .set(authorization(user.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.items.map((item: { name: string }) => item.name)).toEqual([
      'Personal',
      'Karobar Traders',
      'Freelance Studio',
    ]);
  });

  it('validates the workspace payload', async () => {
    const user = await registerUser();
    const invalidBodies: Record<string, unknown>[] = [
      {},
      { name: 'A', type: 'business' },
      { name: 'Valid Name', type: 'shared' },
      { name: 'Valid Name', currency: 'USD' },
      { name: 'Valid Name', ownerId: user.userId },
    ];

    for (const body of invalidBodies) {
      const response = await request(app)
        .post('/api/workspaces')
        .set(authorization(user.accessToken))
        .send(body);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
    }

    // Only the Personal workspace from registration exists.
    expect(await Workspace.countDocuments()).toBe(1);
  });
});

describe('GET /api/workspaces/:id', () => {
  it('returns an owned workspace and validates ids', async () => {
    const user = await registerUser();

    const own = await request(app)
      .get(`/api/workspaces/${user.personalWorkspaceId}`)
      .set(authorization(user.accessToken));
    expect(own.status).toBe(200);
    expect(own.body.data.workspace).toMatchObject({
      id: user.personalWorkspaceId,
      name: 'Personal',
      type: 'personal',
      currency: 'PKR',
    });

    const missing = await request(app)
      .get(`/api/workspaces/${MISSING_WORKSPACE_ID}`)
      .set(authorization(user.accessToken));
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Workspace not found.' },
    });

    for (const badId of ['not-an-id', '12345', 'zzzzzzzzzzzzzzzzzzzzzzzz']) {
      const response = await request(app)
        .get(`/api/workspaces/${badId}`)
        .set(authorization(user.accessToken));
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('PUT /api/workspaces/:id', () => {
  it('updates the name and type of an owned workspace', async () => {
    const user = await registerUser();

    const renamed = await request(app)
      .put(`/api/workspaces/${user.personalWorkspaceId}`)
      .set(authorization(user.accessToken))
      .send({ name: 'Ghar Kharcha' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.workspace).toMatchObject({
      id: user.personalWorkspaceId,
      name: 'Ghar Kharcha',
      type: 'personal',
      currency: 'PKR',
    });

    const created = await request(app)
      .post('/api/workspaces')
      .set(authorization(user.accessToken))
      .send({ name: 'Karobar', type: 'business' })
      .expect(201);
    const businessId = created.body.data.workspace.id as string;

    const updated = await request(app)
      .put(`/api/workspaces/${businessId}`)
      .set(authorization(user.accessToken))
      .send({ name: 'Karobar Enterprises', type: 'business' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.workspace).toMatchObject({
      name: 'Karobar Enterprises',
      type: 'business',
      currency: 'PKR',
    });

    const stored = await Workspace.findById(businessId);
    expect(stored?.name).toBe('Karobar Enterprises');

    // Currency can never be changed.
    const currencyChange = await request(app)
      .put(`/api/workspaces/${businessId}`)
      .set(authorization(user.accessToken))
      .send({ currency: 'USD' });
    expect(currencyChange.status).toBe(400);
  });

  it('refuses changing a business workspace to personal when a personal workspace exists', async () => {
    const user = await registerUser();
    const business = await request(app)
      .post('/api/workspaces')
      .set(authorization(user.accessToken))
      .send({ name: 'Karobar', type: 'business' })
      .expect(201);

    const response = await request(app)
      .put(`/api/workspaces/${business.body.data.workspace.id}`)
      .set(authorization(user.accessToken))
      .send({ type: 'personal' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');
  });

  it('validates the update payload and target workspace', async () => {
    const user = await registerUser();

    const empty = await request(app)
      .put(`/api/workspaces/${user.personalWorkspaceId}`)
      .set(authorization(user.accessToken))
      .send({});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');

    const badType = await request(app)
      .put(`/api/workspaces/${user.personalWorkspaceId}`)
      .set(authorization(user.accessToken))
      .send({ type: 'shared' });
    expect(badType.status).toBe(400);
    expect(badType.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await request(app)
      .put(`/api/workspaces/${MISSING_WORKSPACE_ID}`)
      .set(authorization(user.accessToken))
      .send({ name: 'Renamed' });
    expect(missing.status).toBe(404);

    const badId = await request(app)
      .put('/api/workspaces/not-an-id')
      .set(authorization(user.accessToken))
      .send({ name: 'Renamed' });
    expect(badId.status).toBe(400);
  });
});

describe('workspace isolation between users', () => {
  it('never lists, reads, or updates another user’s workspace', async () => {
    const owner = await registerUser(userA);
    const intruder = await registerUser(userB);

    const ownerBusiness = await request(app)
      .post('/api/workspaces')
      .set(authorization(owner.accessToken))
      .send({ name: 'Ayesha Textiles', type: 'business' })
      .expect(201);
    const ownerBusinessId = ownerBusiness.body.data.workspace.id as string;

    // The intruder's list contains only their own workspace.
    const list = await request(app)
      .get('/api/workspaces')
      .set(authorization(intruder.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.items[0].id).toBe(intruder.personalWorkspaceId);

    // GET on another user's workspace returns the same 404 as a missing one.
    const readOther = await request(app)
      .get(`/api/workspaces/${ownerBusinessId}`)
      .set(authorization(intruder.accessToken));
    const readMissing = await request(app)
      .get(`/api/workspaces/${MISSING_WORKSPACE_ID}`)
      .set(authorization(intruder.accessToken));
    expect(readOther.status).toBe(404);
    expect(readOther.body).toEqual(readMissing.body);

    const readOwnerPersonal = await request(app)
      .get(`/api/workspaces/${owner.personalWorkspaceId}`)
      .set(authorization(intruder.accessToken));
    expect(readOwnerPersonal.status).toBe(404);

    // PUT on another user's workspace also returns 404 and changes nothing.
    const updateOther = await request(app)
      .put(`/api/workspaces/${ownerBusinessId}`)
      .set(authorization(intruder.accessToken))
      .send({ name: 'Hijacked', type: 'business' });
    expect(updateOther.status).toBe(404);
    expect(updateOther.body.error.code).toBe('NOT_FOUND');

    const unchanged = await Workspace.findById(ownerBusinessId);
    expect(unchanged?.name).toBe('Ayesha Textiles');
    expect(String(unchanged?.ownerId)).toBe(owner.userId);

    // The rightful owner is unaffected.
    const stillThere = await request(app)
      .get(`/api/workspaces/${ownerBusinessId}`)
      .set(authorization(owner.accessToken));
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.data.workspace.name).toBe('Ayesha Textiles');

    // Attempting to plant another owner's id is rejected by strict validation.
    const forged = await request(app)
      .post('/api/workspaces')
      .set(authorization(intruder.accessToken))
      .send({ name: 'Forged', type: 'business', ownerId: owner.userId });
    expect(forged.status).toBe(400);
    expect(await Workspace.countDocuments({ ownerId: intruder.userId })).toBe(1);
  });
});
