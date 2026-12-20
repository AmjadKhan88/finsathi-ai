import { getOwnedWorkspace } from '../workspace.service';
import { monthRange, shiftMonth } from '../../utils/dates';
import { getCategoryBreakdown, getFinancialSummary, getMonthlyComparison } from './index';
import { getBudgetProgress, type BudgetProgress } from './budget.service';

export interface FinancialInsight {
  kind: 'trend' | 'category' | 'cashflow' | 'budget';
  message: string;
}

export function buildInsights(input: {
  incomeMinor: number; expensesMinor: number; previousExpensesMinor: number;
  categories: Array<{ category: string; amountMinor: number }>; budgets: BudgetProgress[];
}): FinancialInsight[] {
  const insights: FinancialInsight[] = [];
  if (input.previousExpensesMinor > 0 && input.expensesMinor !== input.previousExpensesMinor) {
    const change = Math.round(Math.abs(input.expensesMinor - input.previousExpensesMinor) * 100 / input.previousExpensesMinor);
    insights.push({ kind: 'trend', message: 'Recorded spending ' + (input.expensesMinor > input.previousExpensesMinor ? 'increased' : 'decreased') +
      ' by ' + change + '% compared with the previous month.' });
  }
  const largest = [...input.categories].sort((a, b) => b.amountMinor - a.amountMinor)[0];
  if (largest && largest.amountMinor > 0) insights.push({ kind: 'category', message: largest.category + ' is the largest recorded expense category this month.' });
  if (input.expensesMinor > input.incomeMinor) insights.push({ kind: 'cashflow', message: 'Recorded outgoing cash flow exceeds incoming cash flow this month.' });
  for (const budget of input.budgets.filter(b => b.status !== 'normal')) {
    insights.push({ kind: 'budget', message: budget.category + ' budget is ' +
      (budget.status === 'exceeded' ? 'at or above its limit.' : 'approaching its limit.') });
  }
  return insights;
}

export async function getMonthlyReport(userId: string, workspaceId: string, month: string) {
  const workspace = await getOwnedWorkspace(userId, workspaceId);
  const range = monthRange(month);
  const [summary, breakdown, revenueBreakdown, comparison, budgets] = await Promise.all([
    getFinancialSummary(workspaceId, range),
    getCategoryBreakdown(workspaceId, range),
    getCategoryBreakdown(workspaceId, { ...range, type: 'income' }),
    getMonthlyComparison(workspaceId, { from: monthRange(shiftMonth(month, -5)).from, to: range.to }),
    getBudgetProgress(userId, workspaceId, month),
  ]);
  const previous = comparison.find(p => p.month === shiftMonth(month, -1));
  const insights = buildInsights({ incomeMinor: summary.incomeMinor, expensesMinor: summary.expensesMinor,
    previousExpensesMinor: previous?.expensesMinor ?? 0, categories: breakdown.categories, budgets });
  return { workspaceId, workspaceName: workspace.name, workspaceType: workspace.type, month,
    summary, breakdown, revenueBreakdown, comparison, budgets, insights };
}
