import { Router } from 'express';
import {
  balance,
  cashFlow,
  categoryBreakdown,
  monthlyComparison,
  monthlyExpenses,
  monthlyIncome,
  savingsRate,
  summary,
} from '../controllers/finance.controller';
import { requireAuth } from '../middleware/requireAuth';
import { requireDatabase } from '../middleware/requireDatabase';
import { validate } from '../middleware/validate';
import {
  categoryBreakdownQuerySchema,
  financeRangeQuerySchema,
} from '../validators/finance.validators';

/**
 * Financial calculation routes mounted at `/api/finance`.
 *
 * Each endpoint maps to one function in `services/finance` and accepts
 * `workspaceId` (optional — defaults to the caller's Personal workspace) plus
 * an inclusive `from` / `to` calendar-date range. All figures are computed by
 * the backend from recorded transactions in that workspace and range.
 */
export const financeRouter = Router();

financeRouter.use(requireDatabase, requireAuth);

financeRouter.get('/summary', validate({ query: financeRangeQuerySchema }), summary);
financeRouter.get('/monthly-income', validate({ query: financeRangeQuerySchema }), monthlyIncome);
financeRouter.get('/monthly-expenses', validate({ query: financeRangeQuerySchema }), monthlyExpenses);
financeRouter.get('/balance', validate({ query: financeRangeQuerySchema }), balance);
financeRouter.get(
  '/category-breakdown',
  validate({ query: categoryBreakdownQuerySchema }),
  categoryBreakdown,
);
financeRouter.get(
  '/monthly-comparison',
  validate({ query: financeRangeQuerySchema }),
  monthlyComparison,
);
financeRouter.get('/savings-rate', validate({ query: financeRangeQuerySchema }), savingsRate);
financeRouter.get('/cash-flow', validate({ query: financeRangeQuerySchema }), cashFlow);
