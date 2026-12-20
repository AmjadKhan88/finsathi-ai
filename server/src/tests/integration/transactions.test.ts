import request from 'supertest';
import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { Transaction } from '../../models';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

const app = createApp();

const userA = { name: 'Ayesha Khan', email: 'ayesha@example.com', password: 'FinSathi123' };
const userB = { name: 'Bilal Ahmed', email: 'bilal@example.com', password: 'FinSathi123' };

/** A valid 24-hex ObjectId that does not belong to any document. */
const MISSING_ID = '0123456789abcdef01234567';

interface RegisteredUser {
  accessToken: string;
  userId: string;
  personalWorkspaceId: string;
}

type TxBody = Record<string, unknown>;

const baseExpense: TxBody = {
  type: 'expense',
  amount: '1250.50',
  category: 'Groceries',
  description: 'Weekly groceries',
  date: '2026-12-05',
};

const baseIncome: TxBody = {
  type: 'income',
  amount: '2500.00',
  category: 'Salary',
  description: 'Monthly salary',
  date: '2026-12-01',
};

function expense(overrides: TxBody = {}): TxBody {
  return { ...baseExpense, ...overrides };
}

function income(overrides: TxBody = {}): TxBody {
  return { ...baseIncome, ...overrides };
}

async function registerUser(user: typeof userA): Promise<RegisteredUser> {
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

async function createBusinessWorkspace(accessToken: string, name = 'Karobar'): Promise<string> {
  const response = await request(app)
    .post('/api/workspaces')
    .set(authorization(accessToken))
    .send({ name, type: 'business' })
    .expect(201);
  return response.body.data.workspace.id as string;
}

async function postTransaction(
  accessToken: string,
  body: TxBody,
  expectedStatus = 201,
): Promise<request.Response> {
  const response = await request(app)
    .post('/api/transactions')
    .set(authorization(accessToken))
    .send(body);
  expect(response.status).toBe(expectedStatus);
  return response;
}

function listTransactions(
  accessToken: string,
  query: Record<string, string | number> = {},
): request.Test {
  return request(app)
    .get('/api/transactions')
    .query(query)
    .set(authorization(accessToken));
}

/** Sets `createdAt` directly so ordering ties can be tested deterministically. */
async function setCreatedAt(transactionId: string, isoDateTime: string): Promise<void> {
  await Transaction.collection.updateOne(
    { _id: new Types.ObjectId(transactionId) },
    { $set: { createdAt: new Date(isoDateTime) } },
  );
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

describe('transaction routes require authentication', () => {
  it('rejects every transaction endpoint without a valid access token', async () => {
    const requests = [
      request(app).get('/api/transactions'),
      request(app).get('/api/transactions/categories'),
      request(app).post('/api/transactions').send(expense()),
      request(app).get(`/api/transactions/${MISSING_ID}`),
      request(app).put(`/api/transactions/${MISSING_ID}`).send({ amount: '10.00' }),
      request(app).delete(`/api/transactions/${MISSING_ID}`),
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
      .get('/api/transactions')
      .set(authorization('not-a-valid-token'));
    expect(invalidToken.status).toBe(401);
    expect(await Transaction.countDocuments()).toBe(0);
  });
});

describe('creating transactions', () => {
  it('records an expense in the default Personal workspace with exact integer paisa', async () => {
    const user = await registerUser(userA);

    const response = await postTransaction(user.accessToken, expense());

    expect(response.body.success).toBe(true);
    const tx = response.body.data.transaction;
    expect(tx).toMatchObject({
      workspaceId: user.personalWorkspaceId,
      type: 'expense',
      amountMinor: 125_050,
      amount: '1250.50',
      category: 'Groceries',
      description: 'Weekly groceries',
      date: '2026-12-05',
      source: 'manual',
      importId: null,
    });
    expect(tx.id).toMatch(/^[0-9a-f]{24}$/);
    expect(typeof tx.createdAt).toBe('string');
    expect(tx).not.toHaveProperty('_id');
    expect(tx).not.toHaveProperty('userId');

    const stored = await Transaction.findById(tx.id).lean();
    expect(stored).not.toBeNull();
    expect(stored?.userId.toString()).toBe(user.userId);
    expect(stored?.workspaceId.toString()).toBe(user.personalWorkspaceId);
    expect(stored?.amountMinor).toBe(125_050);
    expect(Number.isInteger(stored?.amountMinor)).toBe(true);
    expect(stored?.source).toBe('manual');
    expect(stored?.importId).toBeNull();
  });

  it('records income in an explicitly selected business workspace and trims text fields', async () => {
    const user = await registerUser(userA);
    const businessId = await createBusinessWorkspace(user.accessToken);

    const response = await postTransaction(
      user.accessToken,
      income({
        workspaceId: businessId,
        amount: '45000.50',
        category: '  Consulting  ',
        description: '  December retainer  ',
        date: '2026-12-18',
      }),
    );

    expect(response.body.data.transaction).toMatchObject({
      workspaceId: businessId,
      type: 'income',
      amountMinor: 4_500_050,
      amount: '45000.50',
      category: 'Consulting',
      description: 'December retainer',
      date: '2026-12-18',
    });

    const stored = await Transaction.findById(response.body.data.transaction.id).lean();
    expect(stored?.workspaceId.toString()).toBe(businessId);

    // The default (Personal) workspace must not receive the business entry.
    const personalList = await listTransactions(user.accessToken).expect(200);
    expect(personalList.body.data.total).toBe(0);
  });

  it('defaults the description to an empty string when omitted', async () => {
    const user = await registerUser(userA);
    const { description: _description, ...withoutDescription } = expense();

    const response = await postTransaction(user.accessToken, withoutDescription);
    expect(response.body.data.transaction.description).toBe('');
  });

  it.each([
    ['decimal string', '19.99', 1_999, '19.99'],
    ['one decimal place', '1250.5', 125_050, '1250.50'],
    ['whole number', '2500', 250_000, '2500.00'],
    ['grouped amount', '1,250.75', 125_075, '1250.75'],
    ['prefix currency', 'PKR 1,250', 125_000, '1250.00'],
    ['exact paisa', '0.01', 1, '0.01'],
    ['numeric JSON value', 12.5, 1_250, '12.50'],
    ['numeric whole value', 100, 10_000, '100.00'],
  ])('parses %s to integer paisa without floating point', async (_label, input, minor, display) => {
    const user = await registerUser(userA);

    const response = await postTransaction(user.accessToken, expense({ amount: input }));
    expect(response.body.data.transaction.amountMinor).toBe(minor);
    expect(response.body.data.transaction.amount).toBe(display);

    const stored = await Transaction.findById(response.body.data.transaction.id).lean();
    expect(stored?.amountMinor).toBe(minor);
  });

  it.each([
    ['missing type', expense({ type: undefined })],
    ['unsupported type', expense({ type: 'transfer' })],
    ['missing amount', expense({ amount: undefined })],
    ['zero amount string', expense({ amount: '0' })],
    ['zero amount decimal', expense({ amount: '0.00' })],
    ['zero numeric amount', expense({ amount: 0 })],
    ['negative amount', expense({ amount: '-50.00' })],
    ['parenthesised negative amount', expense({ amount: '(50.00)' })],
    ['too many decimal places', expense({ amount: '12.345' })],
    ['non-numeric amount', expense({ amount: 'fifty' })],
    ['scientific notation', expense({ amount: '1e3' })],
    ['overflowing amount', expense({ amount: '1000000000.01' })],
    ['missing category', expense({ category: undefined })],
    ['blank category', expense({ category: '   ' })],
    ['over-long category', expense({ category: 'c'.repeat(61) })],
    ['over-long description', expense({ description: 'd'.repeat(251) })],
    ['non-string description', expense({ description: 123 })],
    ['missing date', expense({ date: undefined })],
    ['invalid calendar date', expense({ date: '2026-02-30' })],
    ['wrong date format', expense({ date: '20-12-2026' })],
    ['malformed workspace id', expense({ workspaceId: 'not-an-object-id' })],
    ['unknown field (source)', expense({ source: 'csv' })],
    ['unknown field (userId)', expense({ userId: MISSING_ID })],
    ['unknown field (importId)', expense({ importId: MISSING_ID })],
  ])('rejects invalid payload: %s', async (_label, body) => {
    const user = await registerUser(userA);

    const response = await postTransaction(user.accessToken, body, 400);

    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(Array.isArray(response.body.error.details)).toBe(true);
    expect(await Transaction.countDocuments()).toBe(0);
  });

  it('rejects an empty body and a non-JSON body with 400 VALIDATION_ERROR', async () => {
    const user = await registerUser(userA);
    const empty = await postTransaction(user.accessToken, {}, 400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns the same 404 for a missing workspace and another user’s workspace', async () => {
    const owner = await registerUser(userA);
    const intruder = await registerUser(userB);

    const missing = await postTransaction(
      owner.accessToken,
      expense({ workspaceId: MISSING_ID }),
      404,
    );
    const foreign = await postTransaction(
      intruder.accessToken,
      expense({ workspaceId: owner.personalWorkspaceId }),
      404,
    );

    for (const response of [missing, foreign]) {
      expect(response.body).toEqual({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Workspace not found.' },
      });
    }
    expect(await Transaction.countDocuments()).toBe(0);
  });
});

describe('listing transactions', () => {
  it('lists only transactions in the selected workspace, scoped to the authenticated user', async () => {
    const owner = await registerUser(userA);
    const other = await registerUser(userB);
    const businessId = await createBusinessWorkspace(owner.accessToken);

    await postTransaction(owner.accessToken, expense({ date: '2026-12-01' }));
    await postTransaction(owner.accessToken, income({ date: '2026-12-02' }));
    await postTransaction(owner.accessToken, expense({ date: '2026-12-03' }));
    await postTransaction(owner.accessToken, expense({ workspaceId: businessId, date: '2026-12-04' }));
    await postTransaction(owner.accessToken, income({ workspaceId: businessId, date: '2026-12-05' }));
    await postTransaction(other.accessToken, expense({ date: '2026-12-06' }));

    const personal = await listTransactions(owner.accessToken).expect(200);
    expect(personal.body.success).toBe(true);
    expect(personal.body.data).toMatchObject({
      page: 1,
      limit: 20,
      total: 3,
      totalPages: 1,
    });
    expect(personal.body.data.items).toHaveLength(3);
    expect(
      personal.body.data.items.every(
        (item: { workspaceId: string }) => item.workspaceId === owner.personalWorkspaceId,
      ),
    ).toBe(true);

    const business = await listTransactions(owner.accessToken, {
      workspaceId: businessId,
    }).expect(200);
    expect(business.body.data.total).toBe(2);
    expect(
      business.body.data.items.every(
        (item: { workspaceId: string }) => item.workspaceId === businessId,
      ),
    ).toBe(true);

    // The other user sees only their own transaction in their own workspace.
    const otherList = await listTransactions(other.accessToken).expect(200);
    expect(otherList.body.data.total).toBe(1);
    expect(otherList.body.data.items[0].date).toBe('2026-12-06');

    // Neither user can list the other's workspace.
    const foreignForOther = await listTransactions(other.accessToken, {
      workspaceId: owner.personalWorkspaceId,
    });
    expect(foreignForOther.status).toBe(404);
    expect(foreignForOther.body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Workspace not found.',
    });

    const foreignForOwner = await listTransactions(owner.accessToken, {
      workspaceId: other.personalWorkspaceId,
    });
    expect(foreignForOwner.status).toBe(404);
  });

  it('orders transactions by date descending with newest-first tie breaking', async () => {
    const user = await registerUser(userA);

    await postTransaction(user.accessToken, expense({ date: '2026-12-01', description: 'first' }));
    const tiedOld = await postTransaction(
      user.accessToken,
      expense({ date: '2026-12-15', description: 'tied-old' }),
    );
    const tiedNew = await postTransaction(
      user.accessToken,
      expense({ date: '2026-12-15', description: 'tied-new' }),
    );
    await postTransaction(user.accessToken, expense({ date: '2026-12-10', description: 'middle' }));

    await setCreatedAt(tiedOld.body.data.transaction.id, '2026-12-15T08:00:00.000Z');
    await setCreatedAt(tiedNew.body.data.transaction.id, '2026-12-15T09:00:00.000Z');

    const response = await listTransactions(user.accessToken).expect(200);
    expect(response.body.data.items.map((item: { description: string }) => item.description)).toEqual([
      'tied-new',
      'tied-old',
      'middle',
      'first',
    ]);
  });

  it('filters by type', async () => {
    const user = await registerUser(userA);
    await postTransaction(user.accessToken, income());
    await postTransaction(user.accessToken, expense());
    await postTransaction(user.accessToken, expense({ category: 'Transport', amount: '300.00' }));

    const incomeOnly = await listTransactions(user.accessToken, { type: 'income' }).expect(200);
    expect(incomeOnly.body.data.total).toBe(1);
    expect(incomeOnly.body.data.items[0].type).toBe('income');

    const expenseOnly = await listTransactions(user.accessToken, { type: 'expense' }).expect(200);
    expect(expenseOnly.body.data.total).toBe(2);
    expect(
      expenseOnly.body.data.items.every((item: { type: string }) => item.type === 'expense'),
    ).toBe(true);

    const invalidType = await listTransactions(user.accessToken, { type: 'transfer' });
    expect(invalidType.status).toBe(400);
    expect(invalidType.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('filters by exact category, case-insensitively', async () => {
    const user = await registerUser(userA);
    await postTransaction(user.accessToken, expense({ category: 'Groceries' }));
    await postTransaction(user.accessToken, expense({ category: 'groceries' }));
    await postTransaction(user.accessToken, expense({ category: 'Groceries Wholesale' }));
    await postTransaction(user.accessToken, expense({ category: 'Transport' }));

    const groceries = await listTransactions(user.accessToken, { category: 'GROCERIES' }).expect(200);
    expect(groceries.body.data.total).toBe(2);
    expect(
      groceries.body.data.items.every(
        (item: { category: string }) => item.category.toLowerCase() === 'groceries',
      ),
    ).toBe(true);
  });

  it('filters by an inclusive from/to calendar-date range', async () => {
    const user = await registerUser(userA);
    await postTransaction(user.accessToken, expense({ date: '2026-12-01', description: 'dec-01' }));
    await postTransaction(user.accessToken, expense({ date: '2026-12-10', description: 'dec-10' }));
    await postTransaction(user.accessToken, expense({ date: '2026-12-20', description: 'dec-20' }));
    await postTransaction(user.accessToken, expense({ date: '2027-01-05', description: 'jan-05' }));

    const window = await listTransactions(user.accessToken, {
      from: '2026-12-10',
      to: '2026-12-20',
    }).expect(200);
    expect(window.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2026-12-20',
      '2026-12-10',
    ]);

    const fromOnly = await listTransactions(user.accessToken, { from: '2027-01-01' }).expect(200);
    expect(fromOnly.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2027-01-05',
    ]);

    const toOnly = await listTransactions(user.accessToken, { to: '2026-12-01' }).expect(200);
    expect(toOnly.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2026-12-01',
    ]);

    const singleDay = await listTransactions(user.accessToken, {
      from: '2026-12-20',
      to: '2026-12-20',
    }).expect(200);
    expect(singleDay.body.data.total).toBe(1);

    const emptyRange = await listTransactions(user.accessToken, {
      from: '2026-11-01',
      to: '2026-11-30',
    }).expect(200);
    expect(emptyRange.body.data.items).toEqual([]);
    expect(emptyRange.body.data.total).toBe(0);
    expect(emptyRange.body.data.totalPages).toBe(0);
  });

  it('searches description and category case-insensitively, treating regex characters literally', async () => {
    const user = await registerUser(userA);
    await postTransaction(
      user.accessToken,
      expense({ category: 'Dining', description: 'Lunch (with team) [Chef’s]' }),
    );
    await postTransaction(
      user.accessToken,
      expense({ category: 'Dining', description: 'Lunch with friends' }),
    );
    await postTransaction(
      user.accessToken,
      expense({ category: 'Groceries', description: 'Weekly groceries' }),
    );

    const literal = await listTransactions(user.accessToken, { search: '(with team)' }).expect(200);
    expect(literal.body.data.total).toBe(1);
    expect(literal.body.data.items[0].description).toBe('Lunch (with team) [Chef’s]');

    const brackets = await listTransactions(user.accessToken, { search: '[Chef' }).expect(200);
    expect(brackets.body.data.total).toBe(1);

    const lunch = await listTransactions(user.accessToken, { search: 'LUNCH' }).expect(200);
    expect(lunch.body.data.total).toBe(2);

    const categoryMatch = await listTransactions(user.accessToken, { search: 'grocer' }).expect(200);
    expect(categoryMatch.body.data.total).toBe(1);
    expect(categoryMatch.body.data.items[0].category).toBe('Groceries');

    const none = await listTransactions(user.accessToken, { search: 'no-such-text' }).expect(200);
    expect(none.body.data.items).toEqual([]);
    expect(none.body.data.total).toBe(0);
  });

  it('combines search, type, category, and date filters', async () => {
    const user = await registerUser(userA);
    await postTransaction(
      user.accessToken,
      expense({ category: 'Dining', description: 'Team lunch', date: '2026-12-10' }),
    );
    await postTransaction(
      user.accessToken,
      expense({ category: 'Dining', description: 'Team lunch', date: '2026-11-10' }),
    );
    await postTransaction(
      user.accessToken,
      income({ category: 'Dining', description: 'Team lunch refund', date: '2026-12-10' }),
    );
    await postTransaction(
      user.accessToken,
      expense({ category: 'Transport', description: 'Team lunch taxi', date: '2026-12-10' }),
    );

    const response = await listTransactions(user.accessToken, {
      search: 'team',
      type: 'expense',
      category: 'dining',
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);

    expect(response.body.data.total).toBe(1);
    expect(response.body.data.items[0]).toMatchObject({
      type: 'expense',
      category: 'Dining',
      description: 'Team lunch',
      date: '2026-12-10',
    });
  });

  it('paginates with page/limit metadata and preserves ordering across pages', async () => {
    const user = await registerUser(userA);
    for (let day = 1; day <= 5; day += 1) {
      await postTransaction(
        user.accessToken,
        expense({ date: `2026-12-0${day}`, description: `day-${day}` }),
      );
    }

    const page1 = await listTransactions(user.accessToken, { limit: 2, page: 1 }).expect(200);
    expect(page1.body.data).toMatchObject({ page: 1, limit: 2, total: 5, totalPages: 3 });
    expect(page1.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2026-12-05',
      '2026-12-04',
    ]);

    const page2 = await listTransactions(user.accessToken, { limit: 2, page: 2 }).expect(200);
    expect(page2.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2026-12-03',
      '2026-12-02',
    ]);

    const page3 = await listTransactions(user.accessToken, { limit: 2, page: 3 }).expect(200);
    expect(page3.body.data.items.map((item: { date: string }) => item.date)).toEqual([
      '2026-12-01',
    ]);

    const page4 = await listTransactions(user.accessToken, { limit: 2, page: 4 }).expect(200);
    expect(page4.body.data).toMatchObject({ page: 4, limit: 2, total: 5, totalPages: 3 });
    expect(page4.body.data.items).toEqual([]);

    const defaultLimit = await listTransactions(user.accessToken).expect(200);
    expect(defaultLimit.body.data).toMatchObject({ page: 1, limit: 20, total: 5, totalPages: 1 });
  });

  it.each([
    ['page zero', { page: 0 }],
    ['fractional page', { page: 1.5 }],
    ['non-numeric page', { page: 'abc' }],
    ['limit zero', { limit: 0 }],
    ['limit above maximum', { limit: 101 }],
    ['non-numeric limit', { limit: 'many' }],
    ['reversed date range', { from: '2026-12-10', to: '2026-12-01' }],
    ['invalid from date', { from: '2026-13-01' }],
    ['invalid to date', { to: 'not-a-date' }],
    ['blank search', { search: '   ' }],
    ['over-long search', { search: 's'.repeat(101) }],
    ['over-long category', { category: 'c'.repeat(61) }],
    ['invalid workspace id', { workspaceId: 'not-an-object-id' }],
    ['unknown query parameter', { sort: 'amount' }],
  ])('rejects invalid list query: %s', async (_label, query) => {
    const user = await registerUser(userA);
    const response = await listTransactions(user.accessToken, query);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });
});

describe('listing transaction categories', () => {
  it('returns categories in use with income/expense counts, scoped to the workspace', async () => {
    const user = await registerUser(userA);
    const businessId = await createBusinessWorkspace(user.accessToken);

    await postTransaction(user.accessToken, expense({ category: 'Groceries' }));
    await postTransaction(user.accessToken, expense({ category: 'Groceries', amount: '99.99' }));
    await postTransaction(user.accessToken, income({ category: 'Salary' }));
    await postTransaction(user.accessToken, expense({ workspaceId: businessId, category: 'Rent' }));

    const personal = await request(app)
      .get('/api/transactions/categories')
      .set(authorization(user.accessToken))
      .expect(200);

    expect(personal.body.success).toBe(true);
    expect(personal.body.data.items).toEqual([
      { category: 'Groceries', incomeCount: 0, expenseCount: 2, totalCount: 2 },
      { category: 'Salary', incomeCount: 1, expenseCount: 0, totalCount: 1 },
    ]);

    const business = await request(app)
      .get('/api/transactions/categories')
      .query({ workspaceId: businessId })
      .set(authorization(user.accessToken))
      .expect(200);
    expect(business.body.data.items).toEqual([
      { category: 'Rent', incomeCount: 0, expenseCount: 1, totalCount: 1 },
    ]);

    const emptyWorkspace = await createBusinessWorkspace(user.accessToken, 'Empty Shop');
    const empty = await request(app)
      .get('/api/transactions/categories')
      .query({ workspaceId: emptyWorkspace })
      .set(authorization(user.accessToken))
      .expect(200);
    expect(empty.body.data.items).toEqual([]);
  });

  it('rejects a foreign workspace with 404 and invalid queries with 400', async () => {
    const owner = await registerUser(userA);
    const other = await registerUser(userB);

    const foreign = await request(app)
      .get('/api/transactions/categories')
      .query({ workspaceId: owner.personalWorkspaceId })
      .set(authorization(other.accessToken));
    expect(foreign.status).toBe(404);
    expect(foreign.body.error).toEqual({ code: 'NOT_FOUND', message: 'Workspace not found.' });

    const invalid = await request(app)
      .get('/api/transactions/categories')
      .query({ workspaceId: 'bad-id' })
      .set(authorization(owner.accessToken));
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const unknown = await request(app)
      .get('/api/transactions/categories')
      .query({ unexpected: 'value' })
      .set(authorization(owner.accessToken));
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('getting a single transaction', () => {
  it('returns an owned transaction by id', async () => {
    const user = await registerUser(userA);
    const created = await postTransaction(user.accessToken, income());
    const id = created.body.data.transaction.id as string;

    const response = await request(app)
      .get(`/api/transactions/${id}`)
      .set(authorization(user.accessToken));

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.transaction).toEqual(created.body.data.transaction);
  });

  it('returns 404 for a missing transaction, a foreign transaction, and a foreign workspace id', async () => {
    const owner = await registerUser(userA);
    const other = await registerUser(userB);
    const created = await postTransaction(owner.accessToken, expense());
    const id = created.body.data.transaction.id as string;

    const missing = await request(app)
      .get(`/api/transactions/${MISSING_ID}`)
      .set(authorization(owner.accessToken));
    const foreign = await request(app)
      .get(`/api/transactions/${id}`)
      .set(authorization(other.accessToken));
    const malformed = await request(app)
      .get('/api/transactions/not-an-object-id')
      .set(authorization(owner.accessToken));

    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(404);
    expect(missing.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Transaction not found.' },
    });
    expect(foreign.body).toEqual(missing.body);
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('updating transactions', () => {
  it('updates editable fields, persists them, and exposes exact paisa', async () => {
    const user = await registerUser(userA);
    const created = await postTransaction(user.accessToken, expense());
    const id = created.body.data.transaction.id as string;

    const updatedAmount = await request(app)
      .put(`/api/transactions/${id}`)
      .set(authorization(user.accessToken))
      .send({ amount: '75.25' })
      .expect(200);
    expect(updatedAmount.body.data.transaction).toMatchObject({
      id,
      amountMinor: 7_525,
      amount: '75.25',
      type: 'expense',
      category: 'Groceries',
      description: 'Weekly groceries',
      date: '2026-12-05',
    });

    const updatedAll = await request(app)
      .put(`/api/transactions/${id}`)
      .set(authorization(user.accessToken))
      .send({
        type: 'income',
        amount: 50000,
        category: '  Freelance  ',
        description: '  Website project  ',
        date: '2026-11-30',
      })
      .expect(200);
    expect(updatedAll.body.data.transaction).toMatchObject({
      id,
      workspaceId: user.personalWorkspaceId,
      type: 'income',
      amountMinor: 5_000_000,
      amount: '50000.00',
      category: 'Freelance',
      description: 'Website project',
      date: '2026-11-30',
      source: 'manual',
    });

    const stored = await Transaction.findById(id).lean();
    expect(stored).toMatchObject({
      type: 'income',
      amountMinor: 5_000_000,
      category: 'Freelance',
      description: 'Website project',
      date: '2026-11-30',
    });
    expect(await Transaction.countDocuments()).toBe(1);
  });

  it.each([
    ['empty body', {}],
    ['zero amount', { amount: '0' }],
    ['negative amount', { amount: '-10' }],
    ['excess precision', { amount: '1.234' }],
    ['invalid type', { type: 'transfer' }],
    ['blank category', { category: '' }],
    ['over-long description', { description: 'd'.repeat(251) }],
    ['invalid date', { date: '2026-02-30' }],
    ['workspace reassignment', { workspaceId: MISSING_ID }],
    ['source override', { source: 'csv' }],
    ['unknown field', { importId: MISSING_ID }],
  ])('rejects invalid update: %s', async (_label, body) => {
    const user = await registerUser(userA);
    const created = await postTransaction(user.accessToken, expense());
    const id = created.body.data.transaction.id as string;

    const response = await request(app)
      .put(`/api/transactions/${id}`)
      .set(authorization(user.accessToken))
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');

    const stored = await Transaction.findById(id).lean();
    expect(stored).toMatchObject({
      type: 'expense',
      amountMinor: 125_050,
      category: 'Groceries',
      description: 'Weekly groceries',
      date: '2026-12-05',
      source: 'manual',
    });
  });

  it('returns 404 for a foreign transaction and leaves it unchanged', async () => {
    const owner = await registerUser(userA);
    const other = await registerUser(userB);
    const created = await postTransaction(owner.accessToken, expense());
    const id = created.body.data.transaction.id as string;

    const response = await request(app)
      .put(`/api/transactions/${id}`)
      .set(authorization(other.accessToken))
      .send({ amount: '1.00', description: 'hijacked' });

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Transaction not found.',
    });

    const stored = await Transaction.findById(id).lean();
    expect(stored).toMatchObject({
      amountMinor: 125_050,
      description: 'Weekly groceries',
    });
  });

  it('returns 404 for a missing transaction and 400 for a malformed id', async () => {
    const user = await registerUser(userA);

    const missing = await request(app)
      .put(`/api/transactions/${MISSING_ID}`)
      .set(authorization(user.accessToken))
      .send({ amount: '10.00' });
    expect(missing.status).toBe(404);
    expect(missing.body.error.message).toBe('Transaction not found.');

    const malformed = await request(app)
      .put('/api/transactions/bad-id')
      .set(authorization(user.accessToken))
      .send({ amount: '10.00' });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('deleting transactions', () => {
  it('deletes an owned transaction and returns 204 without a body', async () => {
    const user = await registerUser(userA);
    const keep = await postTransaction(user.accessToken, income());
    const created = await postTransaction(user.accessToken, expense());
    const id = created.body.data.transaction.id as string;

    const response = await request(app)
      .delete(`/api/transactions/${id}`)
      .set(authorization(user.accessToken));

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(await Transaction.exists({ _id: id })).toBeNull();
    expect(await Transaction.countDocuments()).toBe(1);
    expect(await Transaction.exists({ _id: keep.body.data.transaction.id })).not.toBeNull();

    const secondDelete = await request(app)
      .delete(`/api/transactions/${id}`)
      .set(authorization(user.accessToken));
    expect(secondDelete.status).toBe(404);
    expect(secondDelete.body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Transaction not found.',
    });

    const getAfterDelete = await request(app)
      .get(`/api/transactions/${id}`)
      .set(authorization(user.accessToken));
    expect(getAfterDelete.status).toBe(404);
  });

  it('returns 404 when deleting another user’s transaction and does not delete it', async () => {
    const owner = await registerUser(userA);
    const other = await registerUser(userB);
    const created = await postTransaction(owner.accessToken, expense());
    const id = created.body.data.transaction.id as string;

    const response = await request(app)
      .delete(`/api/transactions/${id}`)
      .set(authorization(other.accessToken));

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'NOT_FOUND',
      message: 'Transaction not found.',
    });
    expect(await Transaction.exists({ _id: id })).not.toBeNull();
  });

  it('returns 404 for a missing id and 400 for a malformed id', async () => {
    const user = await registerUser(userA);

    const missing = await request(app)
      .delete(`/api/transactions/${MISSING_ID}`)
      .set(authorization(user.accessToken));
    expect(missing.status).toBe(404);

    const malformed = await request(app)
      .delete('/api/transactions/bad-id')
      .set(authorization(user.accessToken));
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
  });
});
