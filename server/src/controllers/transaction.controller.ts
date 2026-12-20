import type { Request, Response } from 'express';
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactionCategories,
  listTransactions,
  updateTransaction,
} from '../services/transaction.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  TransactionCategoriesQuery,
  TransactionIdParams,
  UpdateTransactionInput,
} from '../validators/transaction.validators';

function getAuthenticatedUserId(req: Request): string {
  const userId = req.auth?.userId;
  if (!userId) {
    throw AppError.unauthorized('Authentication is required.');
  }
  return userId;
}

/** GET /api/transactions — filtered, searchable, paginated list for one workspace. */
export const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListTransactionsQuery;
  const result = await listTransactions(getAuthenticatedUserId(req), query);
  sendSuccess(res, result);
});

/** GET /api/transactions/categories — categories in use with counts. */
export const categories = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as TransactionCategoriesQuery;
  const items = await listTransactionCategories(getAuthenticatedUserId(req), query);
  sendSuccess(res, { items });
});

/** GET /api/transactions/:id — one owned transaction. */
export const getById = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as TransactionIdParams;
  const transaction = await getTransaction(getAuthenticatedUserId(req), id);
  sendSuccess(res, { transaction });
});

/** POST /api/transactions — records a manual income or expense entry. */
export const create = asyncHandler(async (req: Request, res: Response) => {
  const transaction = await createTransaction(
    getAuthenticatedUserId(req),
    req.body as CreateTransactionInput,
  );
  sendSuccess(res, { transaction }, 201);
});

/** PUT /api/transactions/:id — updates editable fields of an owned transaction. */
export const update = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as TransactionIdParams;
  const transaction = await updateTransaction(
    getAuthenticatedUserId(req),
    id,
    req.body as UpdateTransactionInput,
  );
  sendSuccess(res, { transaction });
});

/** DELETE /api/transactions/:id — deletes an owned transaction. */
export const remove = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params as TransactionIdParams;
  await deleteTransaction(getAuthenticatedUserId(req), id);
  res.status(204).end();
});
