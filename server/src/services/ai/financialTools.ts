import { z } from 'zod';
import { Budget } from '../../models/Budget';
import { listTransactions } from '../transaction.service';
import { getCategoryBreakdown, getFinancialSummary, getMonthlyComparison } from '../finance';
import { currentMonthKarachi, isIsoDate, isMonthKey, monthRange, shiftMonth, todayKarachi } from '../../utils/dates';
import { parseAmountToMinor } from '../../utils/money';

const date = z.string().refine(isIsoDate, 'Use a valid YYYY-MM-DD date.');
const month = z.string().refine(isMonthKey, 'Use YYYY-MM.');
const workspaceId = z.string().regex(/^[a-f\d]{24}$/i);
const minor = z.number().int().nonnegative().safe();
const signed = z.number().int().safe();
const range = { startDate: date, endDate: date };
const base = { workspaceId };
const amount = z.number().positive().max(1_000_000_000);
const category = z.string().trim().min(1).max(60);
const filters = z.object({
  from: date.optional(), to: date.optional(), category: category.optional(),
  type: z.enum(['income', 'expense']).optional(), search: z.string().max(100).optional(),
  limit: z.number().int().min(1).max(50).optional(),
}).strict().refine(v => !v.from || !v.to || v.from <= v.to);
const summaryResult = z.object({
  incomeMinor: minor, expensesMinor: minor, netCashFlowMinor: signed,
  transactionCount: minor, startDate: date, endDate: date,
});
const categoryResult = z.object({ category: z.string(), amountMinor: minor, transactionCount: minor });
const monthResult = z.object({ month, expensesMinor: minor });
const transactionResult = z.object({
  id: z.string(), date, description: z.string(), category: z.string(),
  type: z.enum(['income', 'expense']), amountMinor: minor,
});

function toMinor(value: number): number {
  const parsed = parseAmountToMinor(String(value));
  if (!parsed.ok) throw new Error('Invalid amount.');
  return parsed.value;
}

function monthsBetween(first: string, last: string): number {
  return (Number(last.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
    Number(last.slice(5, 7)) - Number(first.slice(5, 7));
}

function tool<S extends z.ZodType, R extends z.ZodType>(
  description: string, input: S, output: R,
  execute: (args: z.infer<S>, userId: string) => Promise<z.input<R>>,
) {
  return { description, input, output, execute };
}

export const financialTools = {
  getFinancialSummary: tool('Recorded income, expenses and net cash flow for an inclusive date range.',
    z.object({ ...base, ...range }).strict().refine(v => v.startDate <= v.endDate),
    summaryResult, async a => {
      const s = await getFinancialSummary(a.workspaceId, { from: a.startDate, to: a.endDate });
      return { incomeMinor: s.incomeMinor, expensesMinor: s.expensesMinor,
        netCashFlowMinor: s.balanceMinor, transactionCount: s.transactionCount,
        startDate: a.startDate, endDate: a.endDate };
    }),
  analyzeSpending: tool('Expense categories and comparison with the previous month. Period is YYYY-MM.',
    z.object({ ...base, period: month }).strict(),
    z.object({ period: month, totalMinor: minor, previousTotalMinor: minor,
      categories: z.array(categoryResult), trend: z.array(monthResult) }), async a => {
      const from = monthRange(shiftMonth(a.period, -1)).from;
      const to = monthRange(a.period).to;
      const [breakdown, trend] = await Promise.all([
        getCategoryBreakdown(a.workspaceId, monthRange(a.period)),
        getMonthlyComparison(a.workspaceId, { from, to }),
      ]);
      return { period: a.period, totalMinor: breakdown.totalMinor,
        previousTotalMinor: trend[0]?.expensesMinor ?? 0,
        categories: breakdown.categories.slice(0, 30).map(({ category, amountMinor, transactionCount }) =>
          ({ category, amountMinor, transactionCount })),
        trend: trend.map(({ month, expensesMinor }) => ({ month, expensesMinor })) };
    }),
  getTransactions: tool('Find recorded transactions with optional filters. Results are limited to 50.',
    z.object({ ...base, filters }).strict(),
    z.object({ total: minor, items: z.array(transactionResult) }), async (a, userId) => {
      const result = await listTransactions(userId, { workspaceId: a.workspaceId, ...a.filters,
        page: 1, limit: a.filters.limit ?? 20 });
      return { total: result.total, items: result.items.map(t => ({
        id: t.id, date: t.date, description: t.description, category: t.category,
        type: t.type, amountMinor: t.amountMinor,
      })) };
    }),
  checkBudget: tool('Check budgets and recorded expenses for a month. Omit category to inspect all budget categories.',
    z.object({ ...base, category: category.optional(), month }).strict(),
    z.object({ month, budgets: z.array(z.object({ category, limitMinor: minor.nullable(),
      spentMinor: minor, remainingMinor: signed.nullable() })) }),
    async a => {
      const [budgets, breakdown] = await Promise.all([
        Budget.find({ workspaceId: a.workspaceId, month: a.month }).lean(),
        getCategoryBreakdown(a.workspaceId, monthRange(a.month)),
      ]);
      const categories = a.category ? [a.category] : budgets.map(b => b.category);
      return { month: a.month, budgets: categories.map(name => {
        const limitMinor = budgets.find(b => b.category === name)?.monthlyLimitMinor ?? null;
        const spentMinor = breakdown.categories.filter(c => c.category === name)
          .reduce((sum, c) => sum + c.amountMinor, 0);
        return { category: name, limitMinor, spentMinor,
          remainingMinor: limitMinor === null ? null : limitMinor - spentMinor };
      }) };
    }),
  calculateAffordability: tool('Compare a proposed PKR purchase with the all-time recorded net balance. This is not a bank balance.',
    z.object({ ...base, purchaseAmount: amount }).strict(),
    z.object({ purchaseMinor: minor, recordedBalanceMinor: signed, remainingMinor: signed,
      hasRecords: z.boolean(), warnings: z.array(z.string()) }), async a => {
      const s = await getFinancialSummary(a.workspaceId);
      const purchaseMinor = toMinor(a.purchaseAmount);
      const remainingMinor = s.balanceMinor - purchaseMinor;
      const warnings = ['Recorded net balance may differ from available bank funds.'];
      if (!s.transactionCount) warnings.push('No transactions are recorded.');
      if (remainingMinor < 0) warnings.push('The purchase exceeds the recorded net balance.');
      return { purchaseMinor, recordedBalanceMinor: s.balanceMinor, remainingMinor,
        hasRecords: s.transactionCount > 0, warnings };
    }),
  generateSavingsPlan: tool('Estimate monthly savings needed by a target date using the last three complete months of recorded net cash flow.',
    z.object({ ...base, targetAmount: amount, targetDate: date }).strict(),
    z.object({ targetMinor: minor, targetDate: date, months: minor, requiredMonthlyMinor: minor,
      averageMonthlyNetMinor: signed, monthsWithRecords: minor, feasibleEstimate: z.boolean().nullable() }),
    async a => {
      if (a.targetDate < todayKarachi()) throw new Error('Target date is in the past.');
      const current = currentMonthKarachi();
      const months = monthsBetween(current, a.targetDate.slice(0, 7)) + 1;
      const trend = await getMonthlyComparison(a.workspaceId, {
        from: monthRange(shiftMonth(current, -3)).from,
        to: monthRange(shiftMonth(current, -1)).to,
      });
      const recorded = trend.filter(m => m.incomeCount + m.expenseCount > 0);
      const averageMonthlyNetMinor = recorded.length
        ? Math.trunc(recorded.reduce((sum, m) => sum + m.balanceMinor, 0) / recorded.length) : 0;
      const targetMinor = toMinor(a.targetAmount);
      const requiredMonthlyMinor = Math.ceil(targetMinor / months);
      return { targetMinor, targetDate: a.targetDate, months, requiredMonthlyMinor,
        averageMonthlyNetMinor, monthsWithRecords: recorded.length,
        feasibleEstimate: recorded.length < 3 ? null : averageMonthlyNetMinor >= requiredMonthlyMinor };
    }),
};

export type FinancialToolName = keyof typeof financialTools;
export const toolNames = Object.keys(financialTools) as FinancialToolName[];

export function toolDeclarations() {
  return toolNames.map(name => {
    const { $schema: _schema, ...parametersJsonSchema } = z.toJSONSchema(financialTools[name].input);
    return { name, description: financialTools[name].description, parametersJsonSchema };
  });
}

export async function executeFinancialTool(
  name: string, args: unknown, context: { userId: string; workspaceId: string },
): Promise<unknown> {
  if (!toolNames.includes(name as FinancialToolName)) throw new Error('Unknown tool.');
  const definition = financialTools[name as FinancialToolName];
  const parsed = definition.input.safeParse(args);
  if (!parsed.success || parsed.data.workspaceId !== context.workspaceId) throw new Error('Invalid tool arguments.');
  // Each tool has its own validated input and output contract.
  const result = await definition.execute(parsed.data as never, context.userId);
  return definition.output.parse(result);
}
