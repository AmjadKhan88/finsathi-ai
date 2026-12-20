import request from 'supertest';
import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { Transaction } from '../../models';
import {
  calculateCashFlow,
  calculateSavingsRate,
  getCategoryBreakdown,
  getCurrentBalance,
  getFinancialSummary,
  getMonthlyComparison,
  getMonthlyExpenses,
  getMonthlyIncome,
} from '../../services/finance';
import { parseAmountToMinor } from '../../utils/money';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

const app = createApp();

const userA = { name: 'Ayesha Khan', email: 'ayesha@example.com', password: 'FinSathi123' };
const userB = { name: 'Bilal Ahmed', email: 'bilal@example.com', password: 'FinSathi123' };

const MISSING_ID = '0123456789abcdef01234567';

const FINANCE_PATHS = [
  '/api/finance/summary',
  '/api/finance/monthly-income',
  '/api/finance/monthly-expenses',
  '/api/finance/balance',
  '/api/finance/category-breakdown',
  '/api/finance/monthly-comparison',
  '/api/finance/savings-rate',
  '/api/finance/cash-flow',
] as const;

interface RegisteredUser {
  accessToken: string;
  userId: string;
  personalWorkspaceId: string;
}

interface SeedEntry {
  type: 'income' | 'expense';
  amount: string;
  category: string;
  date: string;
  description?: string;
}

/**
 * Owner's Personal workspace fixtures. Amounts are chosen to exercise paisa
 * precision, multiple categories, multiple months, and a nontrivial savings
 * rate.
 */
const personalEntries: SeedEntry[] = [
  { type: 'income', amount: '250000.00', category: 'Salary', date: '2026-12-01' },
  { type: 'income', amount: '45000.50', category: 'Freelance', date: '2026-12-20' },
  { type: 'income', amount: '10000.00', category: 'Salary', date: '2026-11-01' },
  { type: 'expense', amount: '85000.75', category: 'Rent', date: '2026-12-03' },
  { type: 'expense', amount: '12345.25', category: 'Groceries', date: '2026-12-10' },
  { type: 'expense', amount: '5000.50', category: 'Utilities', date: '2026-11-05' },
];

const businessEntries: SeedEntry[] = [
  { type: 'income', amount: '90000.00', category: 'Sales', date: '2026-12-02' },
  { type: 'expense', amount: '25000.00', category: 'Inventory', date: '2026-12-04' },
];

const otherUserEntries: SeedEntry[] = [
  { type: 'income', amount: '500000.00', category: 'Salary', date: '2026-12-01' },
  { type: 'expense', amount: '100000.00', category: 'Rent', date: '2026-12-02' },
];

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

async function seed(workspaceId: string, userId: string, entries: SeedEntry[]): Promise<void> {
  await Transaction.insertMany(
    entries.map((entry) => {
      const parsed = parseAmountToMinor(entry.amount);
      if (!parsed.ok) throw new Error(parsed.error);
      return {
        userId: new Types.ObjectId(userId),
        workspaceId: new Types.ObjectId(workspaceId),
        type: entry.type,
        amountMinor: parsed.value,
        category: entry.category,
        description: entry.description ?? '',
        date: entry.date,
        source: 'manual' as const,
        importId: null,
      };
    }),
  );
}

function getFinance(
  accessToken: string,
  path: string,
  query: Record<string, string | number> = {},
): request.Test {
  return request(app).get(path).query(query).set(authorization(accessToken));
}

interface StandardFixture {
  owner: RegisteredUser;
  other: RegisteredUser;
  businessId: string;
}

/**
 * Seeds three isolated workspaces:
 *  - owner Personal (personalEntries)
 *  - owner Business (businessEntries)
 *  - other user's Personal (otherUserEntries)
 */
async function seedStandardFixture(): Promise<StandardFixture> {
  const owner = await registerUser(userA);
  const other = await registerUser(userB);
  const businessId = await createBusinessWorkspace(owner.accessToken);

  await seed(owner.personalWorkspaceId, owner.userId, personalEntries);
  await seed(businessId, owner.userId, businessEntries);
  await seed(other.personalWorkspaceId, other.userId, otherUserEntries);

  return { owner, other, businessId };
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

describe('finance routes require authentication', () => {
  it('rejects every finance endpoint without a valid access token', async () => {
    for (const path of FINANCE_PATHS) {
      const anonymous = await request(app).get(path);
      expect(anonymous.status).toBe(401);
      expect(anonymous.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED' },
      });

      const invalidToken = await request(app).get(path).set(authorization('not-a-valid-token'));
      expect(invalidToken.status).toBe(401);
      expect(invalidToken.body.error.code).toBe('UNAUTHORIZED');
    }
  });
});

describe('GET /api/finance/summary (getFinancialSummary)', () => {
  it('returns zero totals and a null savings rate for a workspace with no transactions', async () => {
    const user = await registerUser(userA);

    const response = await getFinance(user.accessToken, '/api/finance/summary').expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.summary).toEqual({
      workspaceId: user.personalWorkspaceId,
      range: { from: null, to: null },
      incomeMinor: 0,
      expensesMinor: 0,
      balanceMinor: 0,
      savingsRatePct: null,
      incomeCount: 0,
      expenseCount: 0,
      transactionCount: 0,
    });
  });

  it('calculates exact totals, recorded net balance, savings rate, and counts for one workspace', async () => {
    const { owner } = await seedStandardFixture();

    const response = await getFinance(owner.accessToken, '/api/finance/summary').expect(200);
    const summary = response.body.data.summary;

    // 250,000.00 + 45,000.50 + 10,000.00 = 305,000.50 (30,500,050 paisa)
    expect(summary.incomeMinor).toBe(30_500_050);
    // 85,000.75 + 12,345.25 + 5,000.50 = 102,346.50 (10,234,650 paisa)
    expect(summary.expensesMinor).toBe(10_234_650);
    // 305,000.50 − 102,346.50 = 202,654.00 (20,265,400 paisa)
    expect(summary.balanceMinor).toBe(20_265_400);
    expect(summary.balanceMinor).toBe(summary.incomeMinor - summary.expensesMinor);
    // 202,654.00 / 305,000.50 × 100 = 66.443…% → 66.4
    expect(summary.savingsRatePct).toBe(66.4);
    expect(summary.incomeCount).toBe(3);
    expect(summary.expenseCount).toBe(3);
    expect(summary.transactionCount).toBe(6);
    expect(summary.workspaceId).toBe(owner.personalWorkspaceId);
    expect(summary.range).toEqual({ from: null, to: null });
    expect(Object.keys(summary).sort()).toEqual([
      'balanceMinor',
      'expenseCount',
      'expensesMinor',
      'incomeCount',
      'incomeMinor',
      'range',
      'savingsRatePct',
      'transactionCount',
      'workspaceId',
    ]);
  });

  it('scopes totals to the requested owned workspace and excludes other users', async () => {
    const { owner, businessId } = await seedStandardFixture();

    const business = await getFinance(owner.accessToken, '/api/finance/summary', {
      workspaceId: businessId,
    }).expect(200);

    expect(business.body.data.summary).toMatchObject({
      workspaceId: businessId,
      incomeMinor: 9_000_000,
      expensesMinor: 2_500_000,
      balanceMinor: 6_500_000,
      savingsRatePct: 72.2,
      incomeCount: 1,
      expenseCount: 1,
      transactionCount: 2,
    });
  });

  it('applies an inclusive from/to calendar-date range', async () => {
    const { owner } = await seedStandardFixture();

    const december = await getFinance(owner.accessToken, '/api/finance/summary', {
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);

    expect(december.body.data.summary).toMatchObject({
      range: { from: '2026-12-01', to: '2026-12-31' },
      incomeMinor: 29_500_050,
      expensesMinor: 9_734_600,
      balanceMinor: 19_765_450,
      savingsRatePct: 67,
      incomeCount: 2,
      expenseCount: 2,
      transactionCount: 4,
    });

    const november = await getFinance(owner.accessToken, '/api/finance/summary', {
      from: '2026-11-01',
      to: '2026-11-30',
    }).expect(200);

    // 1,000,000 − 500,050 = 499,950 → 49.995% rounds half-up to 50.0
    expect(november.body.data.summary).toMatchObject({
      incomeMinor: 1_000_000,
      expensesMinor: 500_050,
      balanceMinor: 499_950,
      savingsRatePct: 50,
      incomeCount: 1,
      expenseCount: 1,
      transactionCount: 2,
    });
  });

  it('includes both range boundaries and allows a single-day range with zero income', async () => {
    const { owner } = await seedStandardFixture();

    const singleDay = await getFinance(owner.accessToken, '/api/finance/summary', {
      from: '2026-12-03',
      to: '2026-12-03',
    }).expect(200);

    expect(singleDay.body.data.summary).toEqual({
      workspaceId: owner.personalWorkspaceId,
      range: { from: '2026-12-03', to: '2026-12-03' },
      incomeMinor: 0,
      expensesMinor: 8_500_075,
      balanceMinor: -8_500_075,
      savingsRatePct: null,
      incomeCount: 0,
      expenseCount: 1,
      transactionCount: 1,
    });

    // Inclusive boundary dates are both included.
    const boundary = await getFinance(owner.accessToken, '/api/finance/summary', {
      from: '2026-11-05',
      to: '2026-12-03',
    }).expect(200);
    expect(boundary.body.data.summary).toMatchObject({
      incomeMinor: 25_000_000, // 250,000.00 on 2026-12-01
      expensesMinor: 9_000_125, // 5,000.50 on 2026-11-05 + 85,000.75 on 2026-12-03
      incomeCount: 1,
      expenseCount: 2,
    });
  });

  it('returns an empty range with zero totals when no transaction falls inside the dates', async () => {
    const { owner } = await seedStandardFixture();

    const response = await getFinance(owner.accessToken, '/api/finance/summary', {
      from: '2025-01-01',
      to: '2025-12-31',
    }).expect(200);

    expect(response.body.data.summary).toMatchObject({
      incomeMinor: 0,
      expensesMinor: 0,
      balanceMinor: 0,
      savingsRatePct: null,
      transactionCount: 0,
    });
  });

  it('returns the same 404 for a missing workspace and another user’s workspace', async () => {
    const { owner, other } = await seedStandardFixture();

    const missing = await getFinance(owner.accessToken, '/api/finance/summary', {
      workspaceId: MISSING_ID,
    });
    const foreign = await getFinance(other.accessToken, '/api/finance/summary', {
      workspaceId: owner.personalWorkspaceId,
    });

    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(404);
    expect(missing.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Workspace not found.' },
    });
    expect(foreign.body).toEqual(missing.body);
  });

  it.each([
    ['invalid from date', { from: '2026-13-01' }],
    ['impossible to date', { to: '2026-02-30' }],
    ['malformed from date', { from: '01-12-2026' }],
    ['reversed range', { from: '2026-12-31', to: '2026-12-01' }],
    ['invalid workspace id', { workspaceId: 'not-an-object-id' }],
    ['unknown query parameter', { month: '2026-12' }],
  ])('rejects invalid query: %s', async (_label, query) => {
    const user = await registerUser(userA);

    const response = await getFinance(user.accessToken, '/api/finance/summary', query);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(Array.isArray(response.body.error.details)).toBe(true);
  });
});

describe('GET /api/finance/balance (getCurrentBalance)', () => {
  it('returns the positive recorded net balance and marks it as not negative', async () => {
    const { owner } = await seedStandardFixture();

    const response = await getFinance(owner.accessToken, '/api/finance/balance').expect(200);

    expect(response.body.data.balance).toEqual({
      workspaceId: owner.personalWorkspaceId,
      range: { from: null, to: null },
      incomeMinor: 30_500_050,
      expensesMinor: 10_234_650,
      balanceMinor: 20_265_400,
      isNegative: false,
    });
  });

  it('returns the recorded net balance for a date range (zero-sum months are fine)', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'income', amount: '5000.00', category: 'Salary', date: '2026-12-01' },
      { type: 'expense', amount: '5000.00', category: 'Rent', date: '2026-12-02' },
    ]);

    const response = await getFinance(user.accessToken, '/api/finance/balance', {
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);
    expect(response.body.data.balance).toMatchObject({
      incomeMinor: 500_000,
      expensesMinor: 500_000,
      balanceMinor: 0,
      isNegative: false,
    });
  });
});

describe('recorded net balance when expenses exceed income (negative balance)', () => {
  it('reports a negative recorded balance and negative savings rate without clamping to zero', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'income', amount: '50000.00', category: 'Salary', date: '2026-12-01' },
      { type: 'expense', amount: '75000.25', category: 'Rent', date: '2026-12-03' },
    ]);

    const summary = await getFinance(user.accessToken, '/api/finance/summary').expect(200);
    expect(summary.body.data.summary).toMatchObject({
      incomeMinor: 5_000_000,
      expensesMinor: 7_500_025,
      balanceMinor: -2_500_025,
      // −25,000.25 / 50,000.00 × 100 = −50.0005% → −50.0
      savingsRatePct: -50,
      incomeCount: 1,
      expenseCount: 1,
      transactionCount: 2,
    });

    const balance = await getFinance(user.accessToken, '/api/finance/balance').expect(200);
    expect(balance.body.data.balance).toEqual({
      workspaceId: user.personalWorkspaceId,
      range: { from: null, to: null },
      incomeMinor: 5_000_000,
      expensesMinor: 7_500_025,
      balanceMinor: -2_500_025,
      isNegative: true,
    });
  });

  it('reports a negative recorded balance and a null savings rate when income is zero', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'expense', amount: '1200.00', category: 'Groceries', date: '2026-12-05' },
      { type: 'expense', amount: '0.50', category: 'Utilities', date: '2026-12-06' },
    ]);

    const summary = await getFinance(user.accessToken, '/api/finance/summary').expect(200);
    expect(summary.body.data.summary).toMatchObject({
      incomeMinor: 0,
      expensesMinor: 120_050,
      balanceMinor: -120_050,
      savingsRatePct: null,
      incomeCount: 0,
      expenseCount: 2,
      transactionCount: 2,
    });

    const balance = await getFinance(user.accessToken, '/api/finance/balance').expect(200);
    expect(balance.body.data.balance).toMatchObject({
      balanceMinor: -120_050,
      isNegative: true,
    });

    const cashFlow = await getFinance(user.accessToken, '/api/finance/cash-flow').expect(200);
    expect(cashFlow.body.data.cashFlow).toMatchObject({
      inflowMinor: 0,
      outflowMinor: 120_050,
      netCashFlowMinor: -120_050,
      savingsRatePct: null,
    });
  });

  it('returns a negative rate for expenses above income on the savings-rate endpoint', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'income', amount: '100.00', category: 'Salary', date: '2026-12-01' },
      { type: 'expense', amount: '250.00', category: 'Rent', date: '2026-12-02' },
    ]);

    const response = await getFinance(user.accessToken, '/api/finance/savings-rate').expect(200);
    expect(response.body.data.savingsRate).toEqual({
      workspaceId: user.personalWorkspaceId,
      range: { from: null, to: null },
      incomeMinor: 10_000,
      expensesMinor: 25_000,
      balanceMinor: -15_000,
      savingsRatePct: -150,
    });
  });
});

describe('GET /api/finance/monthly-income and /monthly-expenses', () => {
  it('groups income and expenses by month in ascending order with exact paisa totals', async () => {
    const { owner } = await seedStandardFixture();

    const income = await getFinance(owner.accessToken, '/api/finance/monthly-income').expect(200);
    expect(income.body.data.items).toEqual([
      { month: '2026-11', amountMinor: 1_000_000, transactionCount: 1 },
      { month: '2026-12', amountMinor: 29_500_050, transactionCount: 2 },
    ]);

    const expenses = await getFinance(owner.accessToken, '/api/finance/monthly-expenses').expect(200);
    expect(expenses.body.data.items).toEqual([
      { month: '2026-11', amountMinor: 500_050, transactionCount: 1 },
      { month: '2026-12', amountMinor: 9_734_600, transactionCount: 2 },
    ]);
  });

  it('applies the date range, workspace selection, and keeps workspaces isolated', async () => {
    const { owner, other, businessId } = await seedStandardFixture();

    const decemberIncome = await getFinance(owner.accessToken, '/api/finance/monthly-income', {
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);
    expect(decemberIncome.body.data.items).toEqual([
      { month: '2026-12', amountMinor: 29_500_050, transactionCount: 2 },
    ]);

    const emptiedByRange = await getFinance(owner.accessToken, '/api/finance/monthly-expenses', {
      from: '2026-12-05',
      to: '2026-12-09',
    }).expect(200);
    expect(emptiedByRange.body.data.items).toEqual([]);

    const businessIncome = await getFinance(owner.accessToken, '/api/finance/monthly-income', {
      workspaceId: businessId,
    }).expect(200);
    expect(businessIncome.body.data.items).toEqual([
      { month: '2026-12', amountMinor: 9_000_000, transactionCount: 1 },
    ]);

    // The other user sees only their own income, never the owner's.
    const otherIncome = await getFinance(other.accessToken, '/api/finance/monthly-income').expect(200);
    expect(otherIncome.body.data.items).toEqual([
      { month: '2026-12', amountMinor: 50_000_000, transactionCount: 1 },
    ]);

    const foreign = await getFinance(other.accessToken, '/api/finance/monthly-expenses', {
      workspaceId: businessId,
    });
    expect(foreign.status).toBe(404);
    expect(foreign.body.error).toEqual({ code: 'NOT_FOUND', message: 'Workspace not found.' });
  });

  it('returns empty lists for a workspace without transactions and validates the query', async () => {
    const user = await registerUser(userA);

    const income = await getFinance(user.accessToken, '/api/finance/monthly-income').expect(200);
    expect(income.body.data.items).toEqual([]);
    const expenses = await getFinance(user.accessToken, '/api/finance/monthly-expenses').expect(200);
    expect(expenses.body.data.items).toEqual([]);

    const invalid = await getFinance(user.accessToken, '/api/finance/monthly-income', {
      from: '2026-12-31',
      to: '2026-12-01',
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/finance/category-breakdown (getCategoryBreakdown)', () => {
  async function seedCategoryFixture(): Promise<RegisteredUser> {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'expense', amount: '40000.00', category: 'Groceries', date: '2026-12-02' },
      { type: 'expense', amount: '20000.00', category: 'Groceries', date: '2026-11-15' },
      { type: 'expense', amount: '30000.00', category: 'Rent', date: '2026-12-03' },
      { type: 'expense', amount: '10000.00', category: 'Utilities', date: '2026-12-05' },
      { type: 'income', amount: '100000.00', category: 'Salary', date: '2026-12-01' },
    ]);
    return user;
  }

  it('defaults to expense categories sorted by amount with exact totals, counts, and shares', async () => {
    const user = await seedCategoryFixture();

    const response = await getFinance(user.accessToken, '/api/finance/category-breakdown').expect(200);

    expect(response.body.data.breakdown).toEqual({
      workspaceId: user.personalWorkspaceId,
      range: { from: null, to: null },
      type: 'expense',
      totalMinor: 10_000_000,
      categories: [
        { category: 'Groceries', amountMinor: 6_000_000, transactionCount: 2, sharePct: 60 },
        { category: 'Rent', amountMinor: 3_000_000, transactionCount: 1, sharePct: 30 },
        { category: 'Utilities', amountMinor: 1_000_000, transactionCount: 1, sharePct: 10 },
      ],
    });
  });

  it('supports type=income', async () => {
    const user = await seedCategoryFixture();

    const response = await getFinance(user.accessToken, '/api/finance/category-breakdown', {
      type: 'income',
    }).expect(200);

    expect(response.body.data.breakdown).toMatchObject({
      type: 'income',
      totalMinor: 10_000_000,
      categories: [
        { category: 'Salary', amountMinor: 10_000_000, transactionCount: 1, sharePct: 100 },
      ],
    });
  });

  it('applies the date range and workspace selection', async () => {
    const user = await seedCategoryFixture();
    const businessId = await createBusinessWorkspace(user.accessToken);
    await seed(businessId, user.userId, [
      { type: 'expense', amount: '250.25', category: 'Supplies', date: '2026-12-04' },
      { type: 'expense', amount: '750.75', category: 'Supplies', date: '2026-12-06' },
    ]);

    const december = await getFinance(user.accessToken, '/api/finance/category-breakdown', {
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);
    expect(december.body.data.breakdown).toMatchObject({
      range: { from: '2026-12-01', to: '2026-12-31' },
      totalMinor: 8_000_000,
      categories: [
        { category: 'Groceries', amountMinor: 4_000_000, transactionCount: 1, sharePct: 50 },
        { category: 'Rent', amountMinor: 3_000_000, transactionCount: 1, sharePct: 37.5 },
        { category: 'Utilities', amountMinor: 1_000_000, transactionCount: 1, sharePct: 12.5 },
      ],
    });

    const business = await getFinance(user.accessToken, '/api/finance/category-breakdown', {
      workspaceId: businessId,
    }).expect(200);
    expect(business.body.data.breakdown).toEqual({
      workspaceId: businessId,
      range: { from: null, to: null },
      type: 'expense',
      totalMinor: 100_100,
      categories: [
        { category: 'Supplies', amountMinor: 100_100, transactionCount: 2, sharePct: 100 },
      ],
    });
  });

  it('orders equally sized categories alphabetically', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'expense', amount: '50.00', category: 'Food', date: '2026-12-02' },
      { type: 'expense', amount: '50.00', category: 'Books', date: '2026-12-03' },
    ]);

    const response = await getFinance(user.accessToken, '/api/finance/category-breakdown').expect(200);
    expect(
      response.body.data.breakdown.categories.map((item: { category: string }) => item.category),
    ).toEqual(['Books', 'Food']);
    expect(
      response.body.data.breakdown.categories.map((item: { sharePct: number }) => item.sharePct),
    ).toEqual([50, 50]);
  });

  it('returns an empty breakdown for a workspace without matching transactions', async () => {
    const user = await registerUser(userA);

    const response = await getFinance(user.accessToken, '/api/finance/category-breakdown').expect(200);
    expect(response.body.data.breakdown).toEqual({
      workspaceId: user.personalWorkspaceId,
      range: { from: null, to: null },
      type: 'expense',
      totalMinor: 0,
      categories: [],
    });
  });

  it('rejects invalid type/date queries and foreign workspaces', async () => {
    const { owner, other } = await seedStandardFixture();

    const invalidType = await getFinance(owner.accessToken, '/api/finance/category-breakdown', {
      type: 'transfer',
    });
    expect(invalidType.status).toBe(400);
    expect(invalidType.body.error.code).toBe('VALIDATION_ERROR');

    const reversed = await getFinance(owner.accessToken, '/api/finance/category-breakdown', {
      from: '2026-12-31',
      to: '2026-12-01',
    });
    expect(reversed.status).toBe(400);

    const foreign = await getFinance(other.accessToken, '/api/finance/category-breakdown', {
      workspaceId: owner.personalWorkspaceId,
    });
    expect(foreign.status).toBe(404);
    expect(foreign.body.error).toEqual({ code: 'NOT_FOUND', message: 'Workspace not found.' });
  });
});

describe('GET /api/finance/monthly-comparison (getMonthlyComparison)', () => {
  it('zero-fills every month in a closed from/to range, including empty months', async () => {
    const { owner } = await seedStandardFixture();

    const response = await getFinance(owner.accessToken, '/api/finance/monthly-comparison', {
      from: '2026-10-01',
      to: '2026-12-31',
    }).expect(200);

    expect(response.body.data.items).toEqual([
      {
        month: '2026-10',
        incomeMinor: 0,
        expensesMinor: 0,
        balanceMinor: 0,
        savingsRatePct: null,
        incomeCount: 0,
        expenseCount: 0,
      },
      {
        month: '2026-11',
        incomeMinor: 1_000_000,
        expensesMinor: 500_050,
        balanceMinor: 499_950,
        savingsRatePct: 50,
        incomeCount: 1,
        expenseCount: 1,
      },
      {
        month: '2026-12',
        incomeMinor: 29_500_050,
        expensesMinor: 9_734_600,
        balanceMinor: 19_765_450,
        savingsRatePct: 67,
        incomeCount: 2,
        expenseCount: 2,
      },
    ]);
  });

  it('returns only months containing transactions when the range is open-ended', async () => {
    const { owner } = await seedStandardFixture();

    // Add an October transaction so the gap in November is covered by the open-ended query.
    await seed(owner.personalWorkspaceId, owner.userId, [
      { type: 'expense', amount: '200.00', category: 'Dining', date: '2026-10-15' },
    ]);

    const response = await getFinance(owner.accessToken, '/api/finance/monthly-comparison').expect(200);
    const items = response.body.data.items as Array<{ month: string }>;
    expect(items.map((item) => item.month)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(items[0]).toMatchObject({
      month: '2026-10',
      incomeMinor: 0,
      expensesMinor: 20_000,
      balanceMinor: -20_000,
      savingsRatePct: null,
    });
  });

  it('omits data-free months between open-ended bounds but includes the month of the other bound', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'income', amount: '100.00', category: 'Salary', date: '2026-08-10' },
      { type: 'income', amount: '200.00', category: 'Salary', date: '2026-10-10' },
    ]);

    const fromOnly = await getFinance(user.accessToken, '/api/finance/monthly-comparison', {
      from: '2026-09-01',
    }).expect(200);
    expect((fromOnly.body.data.items as Array<{ month: string }>).map((item) => item.month)).toEqual([
      '2026-10',
    ]);

    const toOnly = await getFinance(user.accessToken, '/api/finance/monthly-comparison', {
      to: '2026-09-30',
    }).expect(200);
    expect((toOnly.body.data.items as Array<{ month: string }>).map((item) => item.month)).toEqual([
      '2026-08',
    ]);

    const both = await getFinance(user.accessToken, '/api/finance/monthly-comparison', {
      from: '2026-08-01',
      to: '2026-10-31',
    }).expect(200);
    expect(both.body.data.items).toHaveLength(3);
  });

  it('scopes comparison to the selected workspace and returns [] for an empty workspace', async () => {
    const { owner, businessId } = await seedStandardFixture();
    const emptyUser = await registerUser({ ...userB, email: 'empty@example.com' });

    const business = await getFinance(owner.accessToken, '/api/finance/monthly-comparison', {
      workspaceId: businessId,
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);
    expect(business.body.data.items).toEqual([
      {
        month: '2026-12',
        incomeMinor: 9_000_000,
        expensesMinor: 2_500_000,
        balanceMinor: 6_500_000,
        savingsRatePct: 72.2,
        incomeCount: 1,
        expenseCount: 1,
      },
    ]);

    const empty = await getFinance(emptyUser.accessToken, '/api/finance/monthly-comparison').expect(200);
    expect(empty.body.data.items).toEqual([]);

    const foreign = await getFinance(emptyUser.accessToken, '/api/finance/monthly-comparison', {
      workspaceId: businessId,
    });
    expect(foreign.status).toBe(404);

    const invalid = await getFinance(owner.accessToken, '/api/finance/monthly-comparison', {
      from: '2026-12-31',
      to: '2026-12-01',
    });
    expect(invalid.status).toBe(400);
  });
});

describe('GET /api/finance/savings-rate (calculateSavingsRate)', () => {
  it('computes the savings rate for the whole workspace and for a date range', async () => {
    const { owner } = await seedStandardFixture();

    const allTime = await getFinance(owner.accessToken, '/api/finance/savings-rate').expect(200);
    expect(allTime.body.data.savingsRate).toEqual({
      workspaceId: owner.personalWorkspaceId,
      range: { from: null, to: null },
      incomeMinor: 30_500_050,
      expensesMinor: 10_234_650,
      balanceMinor: 20_265_400,
      savingsRatePct: 66.4,
    });

    const december = await getFinance(owner.accessToken, '/api/finance/savings-rate', {
      from: '2026-12-01',
      to: '2026-12-31',
    }).expect(200);
    expect(december.body.data.savingsRate).toMatchObject({
      incomeMinor: 29_500_050,
      expensesMinor: 9_734_600,
      savingsRatePct: 67,
    });
  });

  it('returns null when income is zero, 100 when expenses are zero, and 66.7 for 200/300', async () => {
    const zeroIncome = await registerUser(userA);
    await seed(zeroIncome.personalWorkspaceId, zeroIncome.userId, [
      { type: 'expense', amount: '100.00', category: 'Groceries', date: '2026-12-01' },
    ]);
    const nullRate = await getFinance(zeroIncome.accessToken, '/api/finance/savings-rate').expect(200);
    expect(nullRate.body.data.savingsRate.savingsRatePct).toBeNull();
    expect(nullRate.body.data.savingsRate.balanceMinor).toBe(-10_000);

    const zeroExpense = await registerUser(userB);
    await seed(zeroExpense.personalWorkspaceId, zeroExpense.userId, [
      { type: 'income', amount: '100.00', category: 'Salary', date: '2026-12-01' },
    ]);
    const fullRate = await getFinance(zeroExpense.accessToken, '/api/finance/savings-rate').expect(200);
    expect(fullRate.body.data.savingsRate).toMatchObject({
      incomeMinor: 10_000,
      expensesMinor: 0,
      balanceMinor: 10_000,
      savingsRatePct: 100,
    });

    const rounding = await registerUser({ ...userA, email: 'rounding@example.com' });
    await seed(rounding.personalWorkspaceId, rounding.userId, [
      { type: 'income', amount: '300.00', category: 'Salary', date: '2026-12-01' },
      { type: 'expense', amount: '100.00', category: 'Rent', date: '2026-12-02' },
    ]);
    const rounded = await getFinance(rounding.accessToken, '/api/finance/savings-rate').expect(200);
    expect(rounded.body.data.savingsRate.savingsRatePct).toBe(66.7);
  });

  it('returns null for an empty workspace and rejects invalid queries / foreign workspaces', async () => {
    const { owner, other, businessId } = await seedStandardFixture();
    const emptyUser = await registerUser({ ...userA, email: 'empty-savings@example.com' });

    const empty = await getFinance(emptyUser.accessToken, '/api/finance/savings-rate').expect(200);
    expect(empty.body.data.savingsRate).toMatchObject({
      incomeMinor: 0,
      expensesMinor: 0,
      balanceMinor: 0,
      savingsRatePct: null,
    });

    const invalid = await getFinance(owner.accessToken, '/api/finance/savings-rate', {
      from: 'not-a-date',
    });
    expect(invalid.status).toBe(400);

    const foreign = await getFinance(other.accessToken, '/api/finance/savings-rate', {
      workspaceId: businessId,
    });
    expect(foreign.status).toBe(404);
  });
});

describe('GET /api/finance/cash-flow (calculateCashFlow)', () => {
  it('returns recorded inflows, outflows, net cash flow, and counts for a workspace', async () => {
    const { owner } = await seedStandardFixture();

    const response = await getFinance(owner.accessToken, '/api/finance/cash-flow').expect(200);
    const cashFlow = response.body.data.cashFlow;

    expect(cashFlow).toEqual({
      workspaceId: owner.personalWorkspaceId,
      range: { from: null, to: null },
      inflowMinor: 30_500_050,
      outflowMinor: 10_234_650,
      netCashFlowMinor: 20_265_400,
      savingsRatePct: 66.4,
      incomeCount: 3,
      expenseCount: 3,
      transactionCount: 6,
    });
    expect(Object.keys(cashFlow).sort()).toEqual([
      'expenseCount',
      'incomeCount',
      'inflowMinor',
      'netCashFlowMinor',
      'outflowMinor',
      'range',
      'savingsRatePct',
      'transactionCount',
      'workspaceId',
    ]);
  });

  it('returns a negative net cash flow when recorded outflows exceed inflows', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'income', amount: '1000.00', category: 'Sales', date: '2026-12-01' },
      { type: 'expense', amount: '1500.50', category: 'Supplies', date: '2026-12-02' },
    ]);

    const response = await getFinance(user.accessToken, '/api/finance/cash-flow').expect(200);
    expect(response.body.data.cashFlow).toEqual({
      workspaceId: user.personalWorkspaceId,
      range: { from: null, to: null },
      inflowMinor: 100_000,
      outflowMinor: 150_050,
      netCashFlowMinor: -50_050,
      // −50.05% rounds half-up to −50.1
      savingsRatePct: -50.1,
      incomeCount: 1,
      expenseCount: 1,
      transactionCount: 2,
    });
  });

  it('applies range and workspace filters, validates queries, and isolates workspaces', async () => {
    const { owner, other, businessId } = await seedStandardFixture();

    const november = await getFinance(owner.accessToken, '/api/finance/cash-flow', {
      from: '2026-11-01',
      to: '2026-11-30',
    }).expect(200);
    expect(november.body.data.cashFlow).toMatchObject({
      range: { from: '2026-11-01', to: '2026-11-30' },
      inflowMinor: 1_000_000,
      outflowMinor: 500_050,
      netCashFlowMinor: 499_950,
      incomeCount: 1,
      expenseCount: 1,
      transactionCount: 2,
    });

    const business = await getFinance(owner.accessToken, '/api/finance/cash-flow', {
      workspaceId: businessId,
    }).expect(200);
    expect(business.body.data.cashFlow).toMatchObject({
      workspaceId: businessId,
      inflowMinor: 9_000_000,
      outflowMinor: 2_500_000,
      netCashFlowMinor: 6_500_000,
    });

    const otherUserCashFlow = await getFinance(other.accessToken, '/api/finance/cash-flow').expect(200);
    expect(otherUserCashFlow.body.data.cashFlow).toMatchObject({
      inflowMinor: 50_000_000,
      outflowMinor: 10_000_000,
      netCashFlowMinor: 40_000_000,
    });

    const foreign = await getFinance(other.accessToken, '/api/finance/cash-flow', {
      workspaceId: businessId,
    });
    expect(foreign.status).toBe(404);

    const invalid = await getFinance(owner.accessToken, '/api/finance/cash-flow', {
      to: '2026-02-30',
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('financial calculation service functions (direct)', () => {
  it('computes the same workspace- and range-scoped results when called directly', async () => {
    const { owner, businessId } = await seedStandardFixture();
    const workspaceId = owner.personalWorkspaceId;
    const range = { from: '2026-12-01', to: '2026-12-31' };

    await expect(getFinancialSummary(workspaceId)).resolves.toEqual({
      workspaceId,
      range: { from: null, to: null },
      incomeMinor: 30_500_050,
      expensesMinor: 10_234_650,
      balanceMinor: 20_265_400,
      savingsRatePct: 66.4,
      incomeCount: 3,
      expenseCount: 3,
      transactionCount: 6,
    });

    await expect(getFinancialSummary(workspaceId, range)).resolves.toMatchObject({
      range,
      incomeMinor: 29_500_050,
      expensesMinor: 9_734_600,
      balanceMinor: 19_765_450,
      savingsRatePct: 67,
    });

    await expect(getMonthlyIncome(workspaceId)).resolves.toEqual([
      { month: '2026-11', amountMinor: 1_000_000, transactionCount: 1 },
      { month: '2026-12', amountMinor: 29_500_050, transactionCount: 2 },
    ]);

    await expect(getMonthlyExpenses(workspaceId)).resolves.toEqual([
      { month: '2026-11', amountMinor: 500_050, transactionCount: 1 },
      { month: '2026-12', amountMinor: 9_734_600, transactionCount: 2 },
    ]);

    await expect(getCurrentBalance(workspaceId)).resolves.toEqual({
      workspaceId,
      range: { from: null, to: null },
      incomeMinor: 30_500_050,
      expensesMinor: 10_234_650,
      balanceMinor: 20_265_400,
      isNegative: false,
    });

    await expect(getCategoryBreakdown(workspaceId)).resolves.toMatchObject({
      workspaceId,
      type: 'expense',
      totalMinor: 10_234_650,
      categories: [
        { category: 'Rent', amountMinor: 8_500_075, transactionCount: 1, sharePct: 83.1 },
        { category: 'Groceries', amountMinor: 1_234_525, transactionCount: 1, sharePct: 12.1 },
        { category: 'Utilities', amountMinor: 500_050, transactionCount: 1, sharePct: 4.9 },
      ],
    });

    await expect(getMonthlyComparison(workspaceId, range)).resolves.toEqual([
      {
        month: '2026-12',
        incomeMinor: 29_500_050,
        expensesMinor: 9_734_600,
        balanceMinor: 19_765_450,
        savingsRatePct: 67,
        incomeCount: 2,
        expenseCount: 2,
      },
    ]);

    await expect(calculateSavingsRate(workspaceId, range)).resolves.toEqual({
      workspaceId,
      range,
      incomeMinor: 29_500_050,
      expensesMinor: 9_734_600,
      balanceMinor: 19_765_450,
      savingsRatePct: 67,
    });

    await expect(calculateCashFlow(workspaceId)).resolves.toEqual({
      workspaceId,
      range: { from: null, to: null },
      inflowMinor: 30_500_050,
      outflowMinor: 10_234_650,
      netCashFlowMinor: 20_265_400,
      savingsRatePct: 66.4,
      incomeCount: 3,
      expenseCount: 3,
      transactionCount: 6,
    });

    // A different workspace returns only its own figures.
    await expect(getFinancialSummary(businessId)).resolves.toMatchObject({
      workspaceId: businessId,
      incomeMinor: 9_000_000,
      expensesMinor: 2_500_000,
      balanceMinor: 6_500_000,
      savingsRatePct: 72.2,
    });
  });

  it('accepts ObjectId workspace ids and rejects invalid ranges or malformed workspace ids', async () => {
    const user = await registerUser(userA);
    await seed(user.personalWorkspaceId, user.userId, [
      { type: 'income', amount: '100.00', category: 'Salary', date: '2026-12-01' },
    ]);
    const workspaceObjectId = new Types.ObjectId(user.personalWorkspaceId);

    await expect(getCurrentBalance(workspaceObjectId)).resolves.toMatchObject({
      workspaceId: user.personalWorkspaceId,
      balanceMinor: 10_000,
    });

    await expect(
      getFinancialSummary(user.personalWorkspaceId, { from: '2026-12-31', to: '2026-12-01' }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: '`from` must be on or before `to`.',
    });

    await expect(
      getMonthlyIncome(user.personalWorkspaceId, { from: '2026-02-30' }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });

    await expect(calculateCashFlow('not-an-object-id')).rejects.toThrow(RangeError);
  });
});

describe('integer money handling across the transaction and finance APIs', () => {
  it('sums decimal amounts without floating-point drift and reflects writes/deletes immediately', async () => {
    const user = await registerUser(userA);
    const post = (body: Record<string, unknown>) =>
      request(app).post('/api/transactions').set(authorization(user.accessToken)).send(body);

    const firstIncome = await post({
      type: 'income',
      amount: '0.10',
      category: 'Rounding',
      date: '2026-12-01',
    }).expect(201);
    await post({ type: 'income', amount: '0.20', category: 'Rounding', date: '2026-12-02' }).expect(201);
    const editable = await post({
      type: 'income',
      amount: '0.30',
      category: 'Rounding',
      date: '2026-12-03',
    }).expect(201);
    await post({ type: 'expense', amount: '0.01', category: 'Rounding', date: '2026-12-04' }).expect(201);
    await post({ type: 'expense', amount: '0.02', category: 'Rounding', date: '2026-12-05' }).expect(201);

    // 0.10 + 0.20 + 0.30 = 0.60 exactly in paisa (60), not 0.6000000000000001.
    const summary = await getFinance(user.accessToken, '/api/finance/summary').expect(200);
    expect(summary.body.data.summary).toMatchObject({
      incomeMinor: 60,
      expensesMinor: 3,
      balanceMinor: 57,
      savingsRatePct: 95,
      incomeCount: 3,
      expenseCount: 2,
      transactionCount: 5,
    });

    // Editing a transaction changes totals on the next read:
    // income 0.10 + 0.20 + 0.50 = 0.80 and 77 / 80 = 96.25% → 96.3 (half-up).
    await request(app)
      .put(`/api/transactions/${editable.body.data.transaction.id}`)
      .set(authorization(user.accessToken))
      .send({ amount: '0.50' })
      .expect(200);

    const afterEdit = await getFinance(user.accessToken, '/api/finance/summary').expect(200);
    expect(afterEdit.body.data.summary).toMatchObject({
      incomeMinor: 80,
      expensesMinor: 3,
      balanceMinor: 77,
      savingsRatePct: 96.3,
      incomeCount: 3,
      expenseCount: 2,
      transactionCount: 5,
    });

    // Deleting income removes it from every calculation immediately:
    // income 0.20 + 0.50 = 0.70 and 67 / 70 = 95.714…% → 95.7.
    await request(app)
      .delete(`/api/transactions/${firstIncome.body.data.transaction.id}`)
      .set(authorization(user.accessToken))
      .expect(204);

    const afterDelete = await getFinance(user.accessToken, '/api/finance/summary').expect(200);
    expect(afterDelete.body.data.summary).toMatchObject({
      incomeMinor: 70,
      expensesMinor: 3,
      balanceMinor: 67,
      savingsRatePct: 95.7,
      incomeCount: 2,
      transactionCount: 4,
    });
  });
});
