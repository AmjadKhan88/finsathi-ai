import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  workspace: vi.fn(), summary: vi.fn(), categories: vi.fn(), comparison: vi.fn(), budgets: vi.fn(),
}));
vi.mock('../../services/workspace.service', () => ({ getOwnedWorkspace: mocks.workspace }));
vi.mock('../../services/finance/index', () => ({
  getFinancialSummary: mocks.summary, getCategoryBreakdown: mocks.categories,
  getMonthlyComparison: mocks.comparison, calculateSharePct: () => 0,
}));
vi.mock('../../services/finance/budget.service', () => ({ getBudgetProgress: mocks.budgets }));
import { getMonthlyReport } from '../../services/finance/report.service';

beforeEach(() => { vi.resetAllMocks(); });
describe('monthly reports by workspace type', () => {
  it.each([
    { type: 'personal', name: 'Personal', income: 900000, expenses: 400000 },
    { type: 'business', name: 'Shop', income: 2500000, expenses: 1600000 },
  ])('reports recorded $type figures', async ({ type, name, income, expenses }) => {
    mocks.workspace.mockResolvedValue({ type, name });
    mocks.summary.mockResolvedValue({ incomeMinor: income, expensesMinor: expenses, balanceMinor: income - expenses });
    mocks.categories.mockResolvedValue({ categories: [] });
    mocks.comparison.mockResolvedValue([]);
    mocks.budgets.mockResolvedValue([]);
    const report = await getMonthlyReport('user', 'workspace', '2026-12');
    expect(report).toMatchObject({ workspaceType: type, workspaceName: name,
      summary: { incomeMinor: income, expensesMinor: expenses, balanceMinor: income - expenses } });
    expect(mocks.categories).toHaveBeenCalledWith('workspace', expect.objectContaining({ type: 'income' }));
  });
});
