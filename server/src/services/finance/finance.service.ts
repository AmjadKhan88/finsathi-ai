import { Types } from 'mongoose';
import { Transaction, type TransactionType } from '../../models/Transaction';
import { AppError } from '../../utils/AppError';
import { isIsoDate, shiftMonth } from '../../utils/dates';
import { sumMinor } from '../../utils/money';
import {
  calculateBalanceMinor,
  calculateNetCashFlowMinor,
  calculateSavingsRatePct,
  calculateSharePct,
} from './calculations';

/**
 * Workspace-scoped financial calculation service.
 *
 * Every function queries exactly one workspace and an optional inclusive
 * calendar-date range (`from` / `to`, `YYYY-MM-DD`, Asia/Karachi calendar
 * dates as stored on transactions). Amounts are integer paisa and all totals
 * are computed by MongoDB `$sum` over those integers plus the pure helpers in
 * `calculations.ts` — never floating-point accumulation.
 *
 * These are *recorded* figures: they reflect the income and expenses a user
 * entered. They are not a verified bank account balance or bank-confirmed cash
 * flow, and the API/UI must always describe them that way.
 *
 * Callers (routes/controllers) are responsible for confirming that the
 * workspace belongs to the authenticated user before calling these functions.
 */

export interface DateRangeInput {
  from?: string;
  to?: string;
}

export interface ResolvedDateRange {
  from: string | null;
  to: string | null;
}

export interface MonthlyAmount {
  month: string;
  amountMinor: number;
  transactionCount: number;
}

export interface FinancialSummary {
  workspaceId: string;
  range: ResolvedDateRange;
  incomeMinor: number;
  expensesMinor: number;
  /** Recorded net = income − expenses for the range. May be negative. */
  balanceMinor: number;
  /** (Income − Expenses) / Income × 100; `null` when income is zero. */
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
  transactionCount: number;
}

export interface RecordedBalance {
  workspaceId: string;
  range: ResolvedDateRange;
  incomeMinor: number;
  expensesMinor: number;
  /** Recorded net balance (income − expenses). Not a verified bank balance. */
  balanceMinor: number;
  isNegative: boolean;
}

export interface CategoryBreakdownItem {
  category: string;
  amountMinor: number;
  transactionCount: number;
  sharePct: number;
}

export interface CategoryBreakdown {
  workspaceId: string;
  range: ResolvedDateRange;
  type: TransactionType;
  totalMinor: number;
  categories: CategoryBreakdownItem[];
}

export interface CategoryBreakdownOptions extends DateRangeInput {
  type?: TransactionType;
}

export interface MonthlyComparisonPoint {
  month: string;
  incomeMinor: number;
  expensesMinor: number;
  balanceMinor: number;
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
}

export interface SavingsRateResult {
  workspaceId: string;
  range: ResolvedDateRange;
  incomeMinor: number;
  expensesMinor: number;
  balanceMinor: number;
  savingsRatePct: number | null;
}

export interface CashFlowResult {
  workspaceId: string;
  range: ResolvedDateRange;
  inflowMinor: number;
  outflowMinor: number;
  netCashFlowMinor: number;
  savingsRatePct: number | null;
  incomeCount: number;
  expenseCount: number;
  transactionCount: number;
}

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const MAX_COMPARISON_MONTHS = 600;

function toWorkspaceObjectId(workspaceId: string | Types.ObjectId): Types.ObjectId {
  if (workspaceId instanceof Types.ObjectId) return workspaceId;
  if (!OBJECT_ID_PATTERN.test(workspaceId)) {
    throw new RangeError('Invalid workspace id.');
  }
  return new Types.ObjectId(workspaceId);
}

/** Validates and normalizes an inclusive date range. Omitted bounds mean "unbounded". */
export function normalizeDateRange(range: DateRangeInput = {}): ResolvedDateRange {
  const from = range.from ?? null;
  const to = range.to ?? null;

  if (from !== null && !isIsoDate(from)) {
    throw AppError.badRequest('`from` must be a valid calendar date in YYYY-MM-DD format.');
  }
  if (to !== null && !isIsoDate(to)) {
    throw AppError.badRequest('`to` must be a valid calendar date in YYYY-MM-DD format.');
  }
  if (from !== null && to !== null && from > to) {
    throw AppError.badRequest('`from` must be on or before `to`.');
  }

  return { from, to };
}

/** Converts an aggregated value into a safe, non-negative integer of paisa. */
function toMinor(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError('Aggregated amount is not a safe non-negative integer.');
  }
  return amount;
}

function toCount(value: unknown): number {
  const count = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError('Aggregated count is not a safe non-negative integer.');
  }
  return count;
}

function buildMatch(
  workspaceObjectId: Types.ObjectId,
  range: ResolvedDateRange,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const match: Record<string, unknown> = { workspaceId: workspaceObjectId, ...extra };

  if (range.from !== null || range.to !== null) {
    const date: Record<string, string> = {};
    if (range.from !== null) date.$gte = range.from;
    if (range.to !== null) date.$lte = range.to;
    match.date = date;
  }

  return match;
}

interface TypeTotals {
  incomeMinor: number;
  expensesMinor: number;
  incomeCount: number;
  expenseCount: number;
}

interface TypeTotalRow {
  _id: TransactionType;
  totalMinor: number;
  count: number;
}

async function queryTypeTotals(
  workspaceObjectId: Types.ObjectId,
  range: ResolvedDateRange,
): Promise<TypeTotals> {
  const rows = await Transaction.aggregate<TypeTotalRow>([
    { $match: buildMatch(workspaceObjectId, range) },
    {
      $group: {
        _id: '$type',
        totalMinor: { $sum: '$amountMinor' },
        count: { $sum: 1 },
      },
    },
  ]);

  const totals: TypeTotals = { incomeMinor: 0, expensesMinor: 0, incomeCount: 0, expenseCount: 0 };
  for (const row of rows) {
    if (row._id === 'income') {
      totals.incomeMinor = toMinor(row.totalMinor);
      totals.incomeCount = toCount(row.count);
    } else if (row._id === 'expense') {
      totals.expensesMinor = toMinor(row.totalMinor);
      totals.expenseCount = toCount(row.count);
    }
  }
  return totals;
}

function buildSummary(
  workspaceId: string,
  range: ResolvedDateRange,
  totals: TypeTotals,
): FinancialSummary {
  return {
    workspaceId,
    range,
    incomeMinor: totals.incomeMinor,
    expensesMinor: totals.expensesMinor,
    balanceMinor: calculateBalanceMinor(totals.incomeMinor, totals.expensesMinor),
    savingsRatePct: calculateSavingsRatePct(totals.incomeMinor, totals.expensesMinor),
    incomeCount: totals.incomeCount,
    expenseCount: totals.expenseCount,
    transactionCount: totals.incomeCount + totals.expenseCount,
  };
}

interface MonthlyTotalRow {
  _id: string;
  amountMinor: number;
  transactionCount: number;
}

async function queryMonthlyTotals(
  workspaceObjectId: Types.ObjectId,
  range: ResolvedDateRange,
  type: TransactionType,
): Promise<MonthlyAmount[]> {
  const rows = await Transaction.aggregate<MonthlyTotalRow>([
    { $match: buildMatch(workspaceObjectId, range, { type }) },
    {
      $group: {
        _id: { $substrBytes: ['$date', 0, 7] },
        amountMinor: { $sum: '$amountMinor' },
        transactionCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return rows.map((row) => ({
    month: row._id,
    amountMinor: toMinor(row.amountMinor),
    transactionCount: toCount(row.transactionCount),
  }));
}

function monthSequence(startMonth: string, endMonth: string): string[] {
  if (startMonth > endMonth) return [];

  const months: string[] = [];
  for (let month = startMonth; month <= endMonth; month = shiftMonth(month, 1)) {
    months.push(month);
    if (months.length >= MAX_COMPARISON_MONTHS) break;
  }
  return months;
}

/**
 * 1. Financial summary for a workspace and optional date range:
 * income, expenses, recorded net balance, savings rate, and transaction counts.
 */
export async function getFinancialSummary(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<FinancialSummary> {
  const workspaceObjectId = toWorkspaceObjectId(workspaceId);
  const resolved = normalizeDateRange(range);
  const totals = await queryTypeTotals(workspaceObjectId, resolved);
  return buildSummary(String(workspaceObjectId), resolved, totals);
}

/** 2. Recorded income grouped by month (`YYYY-MM`, ascending) for a workspace and range. */
export async function getMonthlyIncome(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<MonthlyAmount[]> {
  const workspaceObjectId = toWorkspaceObjectId(workspaceId);
  const resolved = normalizeDateRange(range);
  return queryMonthlyTotals(workspaceObjectId, resolved, 'income');
}

/** 3. Recorded expenses grouped by month (`YYYY-MM`, ascending) for a workspace and range. */
export async function getMonthlyExpenses(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<MonthlyAmount[]> {
  const workspaceObjectId = toWorkspaceObjectId(workspaceId);
  const resolved = normalizeDateRange(range);
  return queryMonthlyTotals(workspaceObjectId, resolved, 'expense');
}

/**
 * 4. Current recorded net balance = Total Income − Total Expenses.
 * Defaults to the whole history of the workspace; pass a range for a period.
 * This is derived from recorded transactions, not a verified bank balance.
 */
export async function getCurrentBalance(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<RecordedBalance> {
  const summary = await getFinancialSummary(workspaceId, range);
  return {
    workspaceId: summary.workspaceId,
    range: summary.range,
    incomeMinor: summary.incomeMinor,
    expensesMinor: summary.expensesMinor,
    balanceMinor: summary.balanceMinor,
    isNegative: summary.balanceMinor < 0,
  };
}

/**
 * 5. Category breakdown for income or expenses (defaults to expenses) over a
 * workspace and range. Sorted by amount descending, then category ascending.
 */
export async function getCategoryBreakdown(
  workspaceId: string | Types.ObjectId,
  options: CategoryBreakdownOptions = {},
): Promise<CategoryBreakdown> {
  const workspaceObjectId = toWorkspaceObjectId(workspaceId);
  const resolved = normalizeDateRange(options);
  const type: TransactionType = options.type ?? 'expense';

  const rows = await Transaction.aggregate<{
    _id: string;
    amountMinor: number;
    transactionCount: number;
  }>([
    { $match: buildMatch(workspaceObjectId, resolved, { type }) },
    {
      $group: {
        _id: '$category',
        amountMinor: { $sum: '$amountMinor' },
        transactionCount: { $sum: 1 },
      },
    },
    { $sort: { amountMinor: -1, _id: 1 } },
  ]);

  const grouped = rows.map((row) => ({
    category: row._id,
    amountMinor: toMinor(row.amountMinor),
    transactionCount: toCount(row.transactionCount),
  }));
  const totalMinor = sumMinor(grouped.map((item) => item.amountMinor));

  return {
    workspaceId: String(workspaceObjectId),
    range: resolved,
    type,
    totalMinor,
    categories: grouped.map((item) => ({
      ...item,
      sharePct: calculateSharePct(item.amountMinor, totalMinor) ?? 0,
    })),
  };
}

/**
 * 6. Month-by-month income vs. expenses.
 *
 * When both `from` and `to` are supplied, every month in that inclusive range
 * is returned, zero-filled where there are no transactions. When a bound is
 * omitted, only months that contain matching transactions are returned.
 */
export async function getMonthlyComparison(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<MonthlyComparisonPoint[]> {
  const workspaceObjectId = toWorkspaceObjectId(workspaceId);
  const resolved = normalizeDateRange(range);

  const [income, expenses] = await Promise.all([
    queryMonthlyTotals(workspaceObjectId, resolved, 'income'),
    queryMonthlyTotals(workspaceObjectId, resolved, 'expense'),
  ]);

  const incomeByMonth = new Map(income.map((item) => [item.month, item]));
  const expenseByMonth = new Map(expenses.map((item) => [item.month, item]));

  let months: string[];
  if (resolved.from !== null && resolved.to !== null) {
    months = monthSequence(resolved.from.slice(0, 7), resolved.to.slice(0, 7));
  } else {
    months = [...new Set([...incomeByMonth.keys(), ...expenseByMonth.keys()])].sort();
  }

  return months.map((month) => {
    const incomeItem = incomeByMonth.get(month);
    const expenseItem = expenseByMonth.get(month);
    const incomeMinor = incomeItem?.amountMinor ?? 0;
    const expensesMinor = expenseItem?.amountMinor ?? 0;

    return {
      month,
      incomeMinor,
      expensesMinor,
      balanceMinor: calculateBalanceMinor(incomeMinor, expensesMinor),
      savingsRatePct: calculateSavingsRatePct(incomeMinor, expensesMinor),
      incomeCount: incomeItem?.transactionCount ?? 0,
      expenseCount: expenseItem?.transactionCount ?? 0,
    };
  });
}

/**
 * 7. Savings rate = (Income − Expenses) / Income × 100 for a workspace/range.
 * `savingsRatePct` is `null` when no income was recorded in the range.
 */
export async function calculateSavingsRate(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<SavingsRateResult> {
  const summary = await getFinancialSummary(workspaceId, range);
  return {
    workspaceId: summary.workspaceId,
    range: summary.range,
    incomeMinor: summary.incomeMinor,
    expensesMinor: summary.expensesMinor,
    balanceMinor: summary.balanceMinor,
    savingsRatePct: summary.savingsRatePct,
  };
}

/**
 * 8. Recorded cash flow for a workspace/range: inflows (income), outflows
 * (expenses), and net cash flow (inflows − outflows). This reflects recorded
 * transactions only; it is not a bank-verified cash flow statement.
 */
export async function calculateCashFlow(
  workspaceId: string | Types.ObjectId,
  range: DateRangeInput = {},
): Promise<CashFlowResult> {
  const summary = await getFinancialSummary(workspaceId, range);
  return {
    workspaceId: summary.workspaceId,
    range: summary.range,
    inflowMinor: summary.incomeMinor,
    outflowMinor: summary.expensesMinor,
    netCashFlowMinor: calculateNetCashFlowMinor(summary.incomeMinor, summary.expensesMinor),
    savingsRatePct: summary.savingsRatePct,
    incomeCount: summary.incomeCount,
    expenseCount: summary.expenseCount,
    transactionCount: summary.transactionCount,
  };
}
