import { Budget } from '../../models/Budget';
import { AppError } from '../../utils/AppError';
import { monthRange, shiftMonth } from '../../utils/dates';
import { calculateSharePct, getCategoryBreakdown } from './index';
import { getOwnedWorkspace } from '../workspace.service';

export interface BudgetProgress {
  id: string;
  category: string;
  month: string;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  usedPct: number;
  status: 'normal' | 'approaching' | 'exceeded';
  previousSpentMinor: number;
  previousLimitMinor: number | null;
}

export function budgetStatus(spent: number, limit: number): BudgetProgress['status'] {
  if (spent >= limit) return 'exceeded';
  if (spent * 100 >= limit * 80) return 'approaching';
  return 'normal';
}

export async function getBudgetProgress(userId: string, workspaceId: string, month: string): Promise<BudgetProgress[]> {
  await getOwnedWorkspace(userId, workspaceId);
  const previous = shiftMonth(month, -1);
  const [budgets, previousBudgets, current, last] = await Promise.all([
    Budget.find({ workspaceId, month }).sort({ category: 1 }).lean(),
    Budget.find({ workspaceId, month: previous }).lean(),
    getCategoryBreakdown(workspaceId, monthRange(month)),
    getCategoryBreakdown(workspaceId, monthRange(previous)),
  ]);
  const currentSpend = new Map(current.categories.map(c => [c.category, c.amountMinor]));
  const previousSpend = new Map(last.categories.map(c => [c.category, c.amountMinor]));
  const previousLimits = new Map(previousBudgets.map(b => [b.category, b.monthlyLimitMinor]));
  return budgets.map(b => {
    const spentMinor = currentSpend.get(b.category) ?? 0;
    return { id: String(b._id), category: b.category, month, limitMinor: b.monthlyLimitMinor,
      spentMinor, remainingMinor: b.monthlyLimitMinor - spentMinor,
      usedPct: calculateSharePct(spentMinor, b.monthlyLimitMinor) ?? 0,
      status: budgetStatus(spentMinor, b.monthlyLimitMinor),
      previousSpentMinor: previousSpend.get(b.category) ?? 0,
      previousLimitMinor: previousLimits.get(b.category) ?? null };
  });
}

export async function createBudget(userId: string, workspaceId: string,
  input: { category: string; month: string; limitMinor: number }) {
  await getOwnedWorkspace(userId, workspaceId);
  try {
    await Budget.create({ workspaceId, category: input.category, month: input.month, monthlyLimitMinor: input.limitMinor });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw AppError.conflict('A budget already exists for this category and month.');
    throw error;
  }
  return getBudgetProgress(userId, workspaceId, input.month);
}

export async function updateBudget(userId: string, workspaceId: string, id: string, limitMinor: number) {
  await getOwnedWorkspace(userId, workspaceId);
  const budget = await Budget.findOneAndUpdate({ _id: id, workspaceId }, { monthlyLimitMinor: limitMinor }, { new: true });
  if (!budget) throw AppError.notFound('Budget not found.');
  return getBudgetProgress(userId, workspaceId, budget.month);
}
