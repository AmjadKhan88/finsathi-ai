import { describe, expect, it } from 'vitest';
import { budgetStatus } from '../../services/finance/budget.service';
import { buildInsights } from '../../services/finance/report.service';

describe('monthly financial analytics', () => {
  it('classifies budget progress at warning and limit thresholds', () => {
    expect(budgetStatus(79, 100)).toBe('normal');
    expect(budgetStatus(80, 100)).toBe('approaching');
    expect(budgetStatus(100, 100)).toBe('exceeded');
    expect(budgetStatus(120, 100)).toBe('exceeded');
  });

  it('generates insights from the supplied recorded figures', () => {
    const result = buildInsights({
      incomeMinor: 10000, expensesMinor: 15000, previousExpensesMinor: 10000,
      categories: [{ category: 'Rent', amountMinor: 10000 }, { category: 'Travel', amountMinor: 5000 }],
      budgets: [{ id: 'b', category: 'Travel', month: '2026-12', limitMinor: 6000,
        spentMinor: 5000, remainingMinor: 1000, usedPct: 83.3, status: 'approaching',
        previousSpentMinor: 0, previousLimitMinor: null }],
    });
    expect(result).toEqual([
      { kind: 'trend', message: 'Recorded spending increased by 50% compared with the previous month.' },
      { kind: 'category', message: 'Rent is the largest recorded expense category this month.' },
      { kind: 'cashflow', message: 'Recorded outgoing cash flow exceeds incoming cash flow this month.' },
      { kind: 'budget', message: 'Travel budget is approaching its limit.' },
    ]);
  });

  it('does not invent a trend for an empty ledger', () => {
    expect(buildInsights({ incomeMinor: 0, expensesMinor: 0, previousExpensesMinor: 0,
      categories: [], budgets: [] })).toEqual([]);
  });
});
