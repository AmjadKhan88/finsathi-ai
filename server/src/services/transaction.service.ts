import mongoose, { type QueryFilter } from 'mongoose';
import {
  Transaction,
  type TransactionAttributes,
  type TransactionDocument,
  type TransactionType,
} from '../models/Transaction';
import { AppError } from '../utils/AppError';
import { serializeTransaction, type SerializedTransaction } from '../utils/serializers';
import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  TransactionCategoriesQuery,
  UpdateTransactionInput,
} from '../validators/transaction.validators';
import { resolveWorkspaceForUser } from './workspace.service';

const TRANSACTION_NOT_FOUND_MESSAGE = 'Transaction not found.';

export interface TransactionListResult {
  items: SerializedTransaction[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CategoryUsage {
  category: string;
  incomeCount: number;
  expenseCount: number;
  totalCount: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Looks up a transaction owned by the caller. Missing transactions, invalid
 * ids, and transactions belonging to another user all produce the same 404 so
 * ids can never be used to probe other users' records.
 */
async function findOwnedTransaction(
  userId: string,
  transactionId: string,
): Promise<TransactionDocument> {
  if (!mongoose.isValidObjectId(transactionId)) {
    throw AppError.notFound(TRANSACTION_NOT_FOUND_MESSAGE);
  }

  const transaction = await Transaction.findOne({ _id: transactionId, userId });
  if (!transaction) {
    throw AppError.notFound(TRANSACTION_NOT_FOUND_MESSAGE);
  }
  return transaction;
}

/**
 * Lists transactions for one workspace owned by the caller (explicit
 * `workspaceId`, or the default workspace when omitted).
 *
 * Supports type/category/date filters, case-insensitive search over
 * description and category, and offset pagination. Newest first by transaction
 * date, then creation time.
 */
export async function listTransactions(
  userId: string,
  query: ListTransactionsQuery,
): Promise<TransactionListResult> {
  const workspace = await resolveWorkspaceForUser(userId, query.workspaceId);

  const filter: QueryFilter<TransactionAttributes> = {
    workspaceId: workspace._id,
    userId: new mongoose.Types.ObjectId(userId),
  };

  if (query.type !== undefined) {
    filter.type = query.type;
  }

  if (query.category !== undefined) {
    filter.category = new RegExp(`^${escapeRegExp(query.category)}$`, 'i');
  }

  if (query.search !== undefined) {
    const pattern = new RegExp(escapeRegExp(query.search), 'i');
    filter.$or = [{ description: pattern }, { category: pattern }];
  }

  if (query.from !== undefined || query.to !== undefined) {
    const date: Record<string, string> = {};
    if (query.from !== undefined) date.$gte = query.from;
    if (query.to !== undefined) date.$lte = query.to;
    filter.date = date;
  }

  const skip = (query.page - 1) * query.limit;
  const [documents, total] = await Promise.all([
    Transaction.find(filter)
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit),
    Transaction.countDocuments(filter),
  ]);

  return {
    items: documents.map((transaction) => serializeTransaction(transaction)),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}

/** Returns a single transaction owned by the caller or throws 404. */
export async function getTransaction(
  userId: string,
  transactionId: string,
): Promise<SerializedTransaction> {
  const transaction = await findOwnedTransaction(userId, transactionId);
  return serializeTransaction(transaction);
}

/**
 * Records a manual income or expense. The transaction always belongs to the
 * authenticated user; `source` is fixed to `manual` and import fields are null.
 */
export async function createTransaction(
  userId: string,
  input: CreateTransactionInput,
): Promise<SerializedTransaction> {
  const workspace = await resolveWorkspaceForUser(userId, input.workspaceId);

  const transaction = await Transaction.create({
    userId: new mongoose.Types.ObjectId(userId),
    workspaceId: workspace._id,
    type: input.type,
    amountMinor: input.amountMinor,
    category: input.category,
    description: input.description,
    date: input.date,
    source: 'manual',
    importId: null,
  });

  return serializeTransaction(transaction);
}

/**
 * Updates editable fields of a transaction owned by the caller. The workspace
 * and source are immutable; at least one field must be provided.
 */
export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: UpdateTransactionInput,
): Promise<SerializedTransaction> {
  const transaction = await findOwnedTransaction(userId, transactionId);
  if (transaction.invoiceId) throw AppError.conflict('Reverse this payment from the business invoice before changing it.');

  if (input.type !== undefined) transaction.type = input.type;
  if (input.amountMinor !== undefined) transaction.amountMinor = input.amountMinor;
  if (input.category !== undefined) transaction.category = input.category;
  if (input.description !== undefined) transaction.description = input.description;
  if (input.date !== undefined) transaction.date = input.date;

  await transaction.save();
  return serializeTransaction(transaction);
}

/** Deletes a transaction owned by the caller or throws 404. */
export async function deleteTransaction(userId: string, transactionId: string): Promise<void> {
  if (!mongoose.isValidObjectId(transactionId)) {
    throw AppError.notFound(TRANSACTION_NOT_FOUND_MESSAGE);
  }

  const deleted = await Transaction.findOneAndDelete({ _id: transactionId, userId, invoiceId: null });
  if (!deleted) {
    if (await Transaction.exists({ _id: transactionId, userId, invoiceId: { $ne: null } })) {
      throw AppError.conflict('Reverse this payment from the business invoice before deleting it.');
    }
    throw AppError.notFound(TRANSACTION_NOT_FOUND_MESSAGE);
  }
}

/**
 * Categories in use in one workspace with income/expense usage counts.
 * Used by the client's category selector and filter controls.
 */
export async function listTransactionCategories(
  userId: string,
  query: TransactionCategoriesQuery,
): Promise<CategoryUsage[]> {
  const workspace = await resolveWorkspaceForUser(userId, query.workspaceId);

  const rows = await Transaction.aggregate<{
    _id: { category: string; type: TransactionType };
    count: number;
  }>([
    {
      $match: {
        workspaceId: workspace._id,
        userId: new mongoose.Types.ObjectId(userId),
      },
    },
    {
      $group: {
        _id: { category: '$category', type: '$type' },
        count: { $sum: 1 },
      },
    },
  ]);

  const byCategory = new Map<string, CategoryUsage>();
  for (const row of rows) {
    const count = Number.isSafeInteger(row.count) && row.count > 0 ? row.count : 0;
    const entry = byCategory.get(row._id.category) ?? {
      category: row._id.category,
      incomeCount: 0,
      expenseCount: 0,
      totalCount: 0,
    };
    if (row._id.type === 'income') entry.incomeCount += count;
    else entry.expenseCount += count;
    entry.totalCount += count;
    byCategory.set(row._id.category, entry);
  }

  return [...byCategory.values()].sort((a, b) => a.category.localeCompare(b.category));
}
