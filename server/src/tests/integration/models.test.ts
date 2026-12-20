import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  AIConversation,
  Budget,
  Import,
  RefreshToken,
  Transaction,
  User,
  Workspace,
} from '../../models';
import { MAX_AMOUNT_MINOR } from '../../utils/money';
import { clearTestDatabase, connectTestDatabase, disconnectTestDatabase } from '../helpers/testDatabase';

/** Bypasses compile-time enum checks to test runtime schema validation. */
function unchecked(input: Record<string, unknown>): never {
  return input as never;
}

let userId: mongoose.Types.ObjectId;
let workspaceId: mongoose.Types.ObjectId;

beforeAll(async () => {
  await connectTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await clearTestDatabase();

  const user = await User.create({
    name: 'Model Test User',
    email: 'model-test@example.com',
    passwordHash: '$2b$12$not-a-real-hash-only-for-schema-tests',
  });
  userId = user._id;

  const workspace = await Workspace.create({
    ownerId: user._id,
    name: 'Personal',
    type: 'personal',
    currency: 'PKR',
  });
  workspaceId = workspace._id;
});

describe('User model', () => {
  it('lowercases emails, hides password hashes by default, and enforces unique emails', async () => {
    const created = await User.create({
      name: '  Hina Raza  ',
      email: '  HINA@Example.COM ',
      passwordHash: '$2b$12$another-placeholder-hash',
    });

    // `created` is the in-memory document from create(); the stored email is normalized.
    const reloaded = await User.findById(created._id);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.name).toBe('Hina Raza');
    expect(reloaded?.email).toBe('hina@example.com');

    // passwordHash is select:false and stripped from serialization.
    expect(reloaded?.passwordHash).toBeUndefined();
    const json = JSON.parse(JSON.stringify(created)) as Record<string, unknown>;
    expect(json).not.toHaveProperty('passwordHash');

    const withHash = await User.findById(created._id).select('+passwordHash');
    expect(withHash?.passwordHash).toBe('$2b$12$another-placeholder-hash');

    await expect(
      User.create({
        name: 'Duplicate',
        email: 'hina@example.com',
        passwordHash: '$2b$12$yet-another-hash',
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});

describe('Workspace model', () => {
  it('allows many business workspaces but only one personal workspace per user', async () => {
    await expect(
      Workspace.create({ ownerId: userId, name: 'Second Personal', type: 'personal', currency: 'PKR' }),
    ).rejects.toMatchObject({ code: 11000 });

    const first = await Workspace.create({
      ownerId: userId,
      name: 'Karobar',
      type: 'business',
      currency: 'PKR',
    });
    const second = await Workspace.create({
      ownerId: userId,
      name: 'Freelance',
      type: 'business',
      currency: 'PKR',
    });
    expect(String(first.ownerId)).toBe(String(userId));
    expect(second.type).toBe('business');
  });

  it('restricts type and currency', async () => {
    await expect(
      Workspace.create(unchecked({ ownerId: userId, name: 'Bad Type', type: 'shared', currency: 'PKR' })),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);

    await expect(
      Workspace.create(unchecked({ ownerId: userId, name: 'Bad Currency', type: 'business', currency: 'USD' })),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
  });
});

describe('Transaction model', () => {
  const baseTransaction = () => ({
    userId,
    workspaceId,
    type: 'expense' as const,
    amountMinor: 125_050,
    category: 'Groceries',
    description: 'Weekly groceries',
    date: '2026-12-20',
    source: 'manual' as const,
  });

  it('stores integer paisa and exposes the exact decimal amount virtual', async () => {
    const transaction = await Transaction.create(baseTransaction());

    expect(transaction.amountMinor).toBe(125_050);
    expect(transaction.importId).toBeNull();
    expect(transaction.createdAt).toBeInstanceOf(Date);
    expect((transaction.toJSON() as unknown as { amount?: string }).amount).toBe('1250.50');
    expect((transaction.toObject({ virtuals: true }) as unknown as { amount?: string }).amount).toBe(
      '1250.50',
    );
  });

  it('links CSV/PDF transactions to their import record', async () => {
    const importRecord = await Import.create({
      userId,
      workspaceId,
      fileName: 'march-statement.csv',
      fileType: 'csv',
      totalRows: 3,
      importedRows: 2,
      status: 'completed',
    });

    const transaction = await Transaction.create({
      ...baseTransaction(),
      source: 'csv',
      importId: importRecord._id,
    });

    expect(transaction.source).toBe('csv');
    expect(transaction.importId?.equals(importRecord._id)).toBe(true);
    const linked = await Transaction.find({ workspaceId, importId: importRecord._id });
    expect(linked).toHaveLength(1);
  });

  it('rejects invalid amounts, dates, enums, and missing references', async () => {
    const invalidAmounts = [0, -100, 12.5, MAX_AMOUNT_MINOR + 1];
    for (const amountMinor of invalidAmounts) {
      await expect(Transaction.create({ ...baseTransaction(), amountMinor })).rejects.toBeInstanceOf(
        mongoose.Error.ValidationError,
      );
    }

    await expect(
      Transaction.create({ ...baseTransaction(), date: '2026-02-30' }),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
    await expect(
      Transaction.create(unchecked({ ...baseTransaction(), type: 'transfer' })),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
    await expect(
      Transaction.create(unchecked({ ...baseTransaction(), source: 'csv_import' })),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
    await expect(
      Transaction.create({ ...baseTransaction(), category: '   ' }),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);

    const { workspaceId: _omitted, ...withoutWorkspace } = baseTransaction();
    await expect(Transaction.create(withoutWorkspace)).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
  });
});

describe('Budget model', () => {
  it('stores integer paisa with a decimal virtual and one budget per category/month/workspace', async () => {
    const budget = await Budget.create({
      workspaceId,
      category: 'Groceries',
      monthlyLimitMinor: 2_500_000,
      month: '2026-12',
    });

    expect(budget.monthlyLimitMinor).toBe(2_500_000);
    expect(budget.createdAt).toBeInstanceOf(Date);
    expect((budget.toJSON() as unknown as { monthlyLimit?: string }).monthlyLimit).toBe('25000.00');

    await expect(
      Budget.create({
        workspaceId,
        category: 'Groceries',
        monthlyLimitMinor: 3_000_000,
        month: '2026-12',
      }),
    ).rejects.toMatchObject({ code: 11000 });

    // Same category in another month, and another category in the same month, are allowed.
    await Budget.create({
      workspaceId,
      category: 'Groceries',
      monthlyLimitMinor: 2_600_000,
      month: '2027-01',
    });
    await Budget.create({
      workspaceId,
      category: 'Transport',
      monthlyLimitMinor: 800_000,
      month: '2026-12',
    });
    expect(await Budget.countDocuments()).toBe(3);
  });

  it('validates month format, limit, and required references', async () => {
    for (const month of ['2026-13', '2026-1', '26-12', 'December']) {
      await expect(
        Budget.create({ workspaceId, category: 'Food', monthlyLimitMinor: 100_000, month }),
      ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
    }

    for (const monthlyLimitMinor of [0, -1, 100.5, MAX_AMOUNT_MINOR + 1]) {
      await expect(
        Budget.create({ workspaceId, category: 'Food', monthlyLimitMinor, month: '2026-12' }),
      ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
    }

    await expect(
      Budget.create({ workspaceId, category: '  ', monthlyLimitMinor: 100_000, month: '2026-12' }),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
  });
});

describe('Import model', () => {
  it('defaults status and row counters and records the creating user and workspace', async () => {
    const record = await Import.create({
      userId,
      workspaceId,
      fileName: '  march-statement.csv  ',
      fileType: 'csv',
    });

    expect(record.fileName).toBe('march-statement.csv');
    expect(record.status).toBe('pending');
    expect(record.totalRows).toBe(0);
    expect(record.importedRows).toBe(0);
    expect(record.createdAt).toBeInstanceOf(Date);
    expect(record.toObject()).not.toHaveProperty('updatedAt');
    expect(String(record.userId)).toBe(String(userId));
    expect(String(record.workspaceId)).toBe(String(workspaceId));
  });

  it('validates file type, status, row counts, and required fields', async () => {
    const valid = { userId, workspaceId, fileName: 'statement.csv', fileType: 'csv' as const };

    await expect(Import.create(unchecked({ ...valid, fileType: 'xlsx' }))).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
    await expect(Import.create(unchecked({ ...valid, status: 'unknown' }))).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
    await expect(Import.create({ ...valid, totalRows: -1 })).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
    await expect(Import.create({ ...valid, importedRows: 1.5 })).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
    await expect(Import.create({ ...valid, fileName: '' })).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
  });
});

describe('AIConversation model', () => {
  it('stores ordered user/assistant messages and updates timestamps on change', async () => {
    const conversation = await AIConversation.create({
      userId,
      workspaceId,
      messages: [
        { role: 'user', content: 'How much did I spend on groceries?' },
        { role: 'assistant', content: 'You spent PKR 12,500.50 on groceries this month.' },
      ],
    });

    expect(conversation.messages).toHaveLength(2);
    expect(conversation.messages[0]).toMatchObject({
      role: 'user',
      content: 'How much did I spend on groceries?',
    });
    expect(conversation.messages[0]?.createdAt).toBeInstanceOf(Date);
    expect(conversation.createdAt).toBeInstanceOf(Date);
    expect(conversation.updatedAt).toBeInstanceOf(Date);

    const previousUpdatedAt = conversation.updatedAt.getTime();
    conversation.messages.push({ role: 'user', content: 'And last month?', createdAt: new Date() });
    await conversation.save();

    const reloaded = await AIConversation.findById(conversation._id);
    expect(reloaded?.messages).toHaveLength(3);
    expect(reloaded?.updatedAt.getTime()).toBeGreaterThanOrEqual(previousUpdatedAt);
  });

  it('rejects unknown roles, empty content, oversized histories, and missing references', async () => {
    const base = { userId, workspaceId };

    await expect(
      AIConversation.create(unchecked({ ...base, messages: [{ role: 'system', content: 'No' }] })),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);
    await expect(
      AIConversation.create({ ...base, messages: [{ role: 'user', content: '   ' }] }),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);

    const tooMany = Array.from({ length: 201 }, () => ({ role: 'user', content: 'Hello' }));
    await expect(
      AIConversation.create(unchecked({ ...base, messages: tooMany })),
    ).rejects.toBeInstanceOf(mongoose.Error.ValidationError);

    await expect(AIConversation.create({ userId, messages: [] })).rejects.toBeInstanceOf(
      mongoose.Error.ValidationError,
    );
  });
});

describe('model indexes', () => {
  interface IndexInfo {
    name: string;
    unique?: boolean;
    expireAfterSeconds?: number;
    partialFilterExpression?: Record<string, unknown>;
  }

  async function indexesOf(model: { collection: { indexes(): Promise<unknown[]> } }) {
    return (await model.collection.indexes()) as IndexInfo[];
  }

  it('creates the expected unique, TTL, and query indexes', async () => {
    const userIndexes = await indexesOf(User);
    expect(userIndexes).toContainEqual(expect.objectContaining({ name: 'email_1', unique: true }));

    const workspaceIndexes = await indexesOf(Workspace);
    expect(workspaceIndexes).toContainEqual(
      expect.objectContaining({
        name: 'ownerId_1_type_1',
        unique: true,
        partialFilterExpression: { type: 'personal' },
      }),
    );
    expect(workspaceIndexes.some((index) => index.name === 'ownerId_1_createdAt_1')).toBe(true);

    const tokenIndexes = await indexesOf(RefreshToken);
    expect(tokenIndexes).toContainEqual(
      expect.objectContaining({ name: 'tokenHash_1', unique: true }),
    );
    expect(tokenIndexes).toContainEqual(
      expect.objectContaining({ name: 'expiresAt_1', expireAfterSeconds: 0 }),
    );

    const transactionIndexes = await indexesOf(Transaction);
    const transactionIndexNames = transactionIndexes.map((index) => index.name);
    expect(transactionIndexNames).toEqual(
      expect.arrayContaining([
        'workspaceId_1_date_-1_createdAt_-1',
        'userId_1_workspaceId_1',
        'workspaceId_1_category_1_date_-1',
        'workspaceId_1_importId_1',
      ]),
    );

    const budgetIndexes = await indexesOf(Budget);
    expect(budgetIndexes).toContainEqual(
      expect.objectContaining({ name: 'workspaceId_1_month_1_category_1', unique: true }),
    );

    const importIndexNames = (await indexesOf(Import)).map((index) => index.name);
    expect(importIndexNames).toEqual(
      expect.arrayContaining(['workspaceId_1_createdAt_-1', 'userId_1_createdAt_-1']),
    );

    const conversationIndexNames = (await indexesOf(AIConversation)).map((index) => index.name);
    expect(conversationIndexNames).toContain('userId_1_workspaceId_1_updatedAt_-1');
  });
});
