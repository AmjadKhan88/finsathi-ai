import { Router } from 'express';
import {
  categories,
  create,
  getById,
  list,
  remove,
  update,
} from '../controllers/transaction.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { validate } from '../middleware/validate';
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  transactionCategoriesQuerySchema,
  transactionIdParamsSchema,
  updateTransactionSchema,
} from '../validators/transaction.validators';

/**
 * Transaction routes mounted at `/api/transactions`.
 *
 * Every route requires a connected database and a valid Bearer access token.
 * Workspace ownership (for `workspaceId` selection) and transaction ownership
 * (for `:id`) are enforced in the service layer; other users' records return
 * the same 404 as missing ones. `/categories` is declared before `/:id` so the
 * literal path is not captured as an identifier.
 */
export const transactionRouter = Router();

transactionRouter.use(requireDatabase, requireAuth);

transactionRouter.get(
  '/categories',
  validate({ query: transactionCategoriesQuerySchema }),
  categories,
);
transactionRouter.get('/', validate({ query: listTransactionsQuerySchema }), list);
transactionRouter.post('/', validate({ body: createTransactionSchema }), create);
transactionRouter.get('/:id', validate({ params: transactionIdParamsSchema }), getById);
transactionRouter.put(
  '/:id',
  validate({ params: transactionIdParamsSchema, body: updateTransactionSchema }),
  update,
);
transactionRouter.delete('/:id', validate({ params: transactionIdParamsSchema }), remove);
