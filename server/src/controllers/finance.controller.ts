import type { Request, Response } from 'express';
import {
  calculateCashFlow,
  calculateSavingsRate,
  getCategoryBreakdown,
  getCurrentBalance,
  getFinancialSummary,
  getMonthlyComparison,
  getMonthlyExpenses,
  getMonthlyIncome,
  type DateRangeInput,
} from '../services/finance';
import { resolveWorkspaceForUser } from '../services/workspace.service';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import type {
  CategoryBreakdownQuery,
  FinanceRangeQuery,
} from '../validators/finance.validators';

function getAuthenticatedUserId(req: Request): string {
  const userId = req.auth?.userId;
  if (!userId) {
    throw AppError.unauthorized('Authentication is required.');
  }
  return userId;
}

/**
 * Resolves the workspace targeted by a finance request: the explicit
 * `workspaceId` query parameter (which must be owned by the caller) or the
 * caller's default workspace. Every calculation is then scoped to that id.
 */
async function resolveFinanceWorkspace(userId: string, workspaceId?: string): Promise<string> {
  const workspace = await resolveWorkspaceForUser(userId, workspaceId);
  return String(workspace._id);
}

function toRange(query: FinanceRangeQuery): DateRangeInput {
  return { from: query.from, to: query.to };
}

/** GET /api/finance/summary — income, expenses, net balance, savings rate, counts. */
export const summary = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const result = await getFinancialSummary(workspaceId, toRange(query));
  sendSuccess(res, { summary: result });
});

/** GET /api/finance/monthly-income — recorded income grouped by month. */
export const monthlyIncome = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const items = await getMonthlyIncome(workspaceId, toRange(query));
  sendSuccess(res, { items });
});

/** GET /api/finance/monthly-expenses — recorded expenses grouped by month. */
export const monthlyExpenses = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const items = await getMonthlyExpenses(workspaceId, toRange(query));
  sendSuccess(res, { items });
});

/** GET /api/finance/balance — current recorded net balance (income − expenses). */
export const balance = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const result = await getCurrentBalance(workspaceId, toRange(query));
  sendSuccess(res, { balance: result });
});

/** GET /api/finance/category-breakdown — per-category totals and shares (default expenses). */
export const categoryBreakdown = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as CategoryBreakdownQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const result = await getCategoryBreakdown(workspaceId, {
    ...toRange(query),
    type: query.type,
  });
  sendSuccess(res, { breakdown: result });
});

/** GET /api/finance/monthly-comparison — income vs. expenses by month. */
export const monthlyComparison = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const items = await getMonthlyComparison(workspaceId, toRange(query));
  sendSuccess(res, { items });
});

/** GET /api/finance/savings-rate — (income − expenses) / income × 100 (null if no income). */
export const savingsRate = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const result = await calculateSavingsRate(workspaceId, toRange(query));
  sendSuccess(res, { savingsRate: result });
});

/** GET /api/finance/cash-flow — recorded inflows, outflows, and net cash flow. */
export const cashFlow = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as FinanceRangeQuery;
  const workspaceId = await resolveFinanceWorkspace(getAuthenticatedUserId(req), query.workspaceId);
  const result = await calculateCashFlow(workspaceId, toRange(query));
  sendSuccess(res, { cashFlow: result });
});
