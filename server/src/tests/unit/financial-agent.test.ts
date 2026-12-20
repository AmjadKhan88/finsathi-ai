import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GeminiGenerate } from '../../services/ai/geminiClient';

const mocks = vi.hoisted(() => ({
  summary: vi.fn(), breakdown: vi.fn(), comparison: vi.fn(), transactions: vi.fn(),
  budget: vi.fn(), create: vi.fn(), workspace: vi.fn(),
}));
vi.mock('../../services/finance', () => ({
  getFinancialSummary: mocks.summary, getCategoryBreakdown: mocks.breakdown,
  getMonthlyComparison: mocks.comparison,
}));
vi.mock('../../services/transaction.service', () => ({ listTransactions: mocks.transactions }));
vi.mock('../../models/Budget', () => ({ Budget: { find: () => ({ lean: mocks.budget }) } }));
vi.mock('../../models/AIConversation', () => ({
  AIConversation: { create: mocks.create }, MAX_CONVERSATION_MESSAGES: 200, MAX_MESSAGE_CONTENT_LENGTH: 20000,
}));
vi.mock('../../services/workspace.service', () => ({ getOwnedWorkspace: mocks.workspace }));

import { executeFinancialTool, toolDeclarations } from '../../services/ai/financialTools';
import { runFinancialAgent } from '../../services/ai/agent.service';

const workspaceId = '657f1f77bcf86cd799439011';
const context = { workspaceId, userId: '657f1f77bcf86cd799439012' };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.workspace.mockResolvedValue({ _id: workspaceId });
  mocks.summary.mockResolvedValue({ incomeMinor: 10000000, expensesMinor: 4000000,
    balanceMinor: 6000000, transactionCount: 4 });
  mocks.create.mockResolvedValue({ _id: 'conversation' });
});

describe('financial agent calculations', () => {
  it('calculates affordability using recorded net balance in paisa', async () => {
    const result = await executeFinancialTool('calculateAffordability', { workspaceId, purchaseAmount: 15000 }, context);
    expect(result).toMatchObject({ purchaseMinor: 1500000, recordedBalanceMinor: 6000000,
      remainingMinor: 4500000, hasRecords: true });
  });

  it('reports missing budgets without inventing a limit', async () => {
    mocks.budget.mockResolvedValue([]);
    mocks.breakdown.mockResolvedValue({ categories: [{ category: 'Food', amountMinor: 125000 }] });
    expect(await executeFinancialTool('checkBudget', { workspaceId, category: 'Food', month: '2026-12' }, context))
      .toMatchObject({ budgets: [{ limitMinor: null, spentMinor: 125000, remainingMinor: null }] });
  });

  it('compares spending against the previous month', async () => {
    mocks.breakdown.mockResolvedValue({ totalMinor: 30000,
      categories: [{ category: 'Food', amountMinor: 30000, transactionCount: 2 }] });
    mocks.comparison.mockResolvedValue([
      { month: '2026-11', expensesMinor: 20000 },
      { month: '2026-12', expensesMinor: 30000 },
    ]);
    expect(await executeFinancialTool('analyzeSpending', { workspaceId, period: '2026-12' }, context))
      .toMatchObject({ totalMinor: 30000, previousTotalMinor: 20000,
        categories: [{ category: 'Food', amountMinor: 30000 }] });
  });

  it('returns matching transaction records', async () => {
    mocks.transactions.mockResolvedValue({ total: 1, items: [{
      id: 'record-1', date: '2026-12-01', description: 'Groceries',
      category: 'Food', type: 'expense', amountMinor: 125000,
    }] });
    expect(await executeFinancialTool('getTransactions', { workspaceId, filters: { category: 'Food' } }, context))
      .toMatchObject({ total: 1, items: [{ id: 'record-1', amountMinor: 125000 }] });
    expect(mocks.transactions).toHaveBeenCalledWith(context.userId, expect.objectContaining({ workspaceId, category: 'Food' }));
  });

  it('estimates savings from recorded months and target date', async () => {
    mocks.comparison.mockResolvedValue([
      { incomeCount: 1, expenseCount: 1, balanceMinor: 100000 },
      { incomeCount: 1, expenseCount: 1, balanceMinor: 200000 },
      { incomeCount: 1, expenseCount: 1, balanceMinor: 300000 },
    ]);
    expect(await executeFinancialTool('generateSavingsPlan', { workspaceId, targetAmount: 12000,
      targetDate: '2099-12-31' }, context))
      .toMatchObject({ targetMinor: 1200000, averageMonthlyNetMinor: 200000,
        monthsWithRecords: 3, feasibleEstimate: true });
  });

  it('rejects invalid financial tool arguments', async () => {
    await expect(executeFinancialTool('getFinancialSummary',
      { workspaceId, startDate: '2026-12-31', endDate: '2026-12-01' }, context)).rejects.toThrow();
    await expect(executeFinancialTool('calculateAffordability',
      { workspaceId, purchaseAmount: -1 }, context)).rejects.toThrow();
  });

  it('does not produce an answer when financial retrieval fails', async () => {
    mocks.summary.mockRejectedValue(new Error('Database unavailable'));
    const generate: GeminiGenerate = vi.fn()
      .mockResolvedValueOnce({ content: { role: 'model', parts: [] }, text: '',
        calls: [{ name: 'calculateAffordability', args: { workspaceId, purchaseAmount: 15000 } }] })
      .mockResolvedValueOnce({ content: { role: 'model', parts: [] }, text: 'An unsupported answer', calls: [] });
    await expect(runFinancialAgent(context.userId, { workspaceId, message: 'Can I afford it?' }, generate))
      .rejects.toThrow('Financial data could not be retrieved');
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('passes actual tool results to the next Gemini turn and stores the reply', async () => {
    const generate: GeminiGenerate = vi.fn()
      .mockResolvedValueOnce({ content: { role: 'model', parts: [] }, text: '',
        calls: [{ name: 'getFinancialSummary', args: { workspaceId, startDate: '2026-12-01', endDate: '2026-12-31' } }] })
      .mockResolvedValueOnce({ content: { role: 'model', parts: [] }, text: 'Recorded net is PKR 60,000.', calls: [] });
    const result = await runFinancialAgent(context.userId, { workspaceId, message: 'Summarize December' }, generate);
    expect(result.toolActivity[0]).toMatchObject({ success: true, data: { netCashFlowMinor: 6000000 } });
    expect(vi.mocked(generate).mock.calls[1]?.[0]).toEqual(expect.arrayContaining([
      expect.objectContaining({ parts: [expect.objectContaining({
        functionResponse: expect.objectContaining({ name: 'getFinancialSummary',
          response: expect.objectContaining({ result: expect.objectContaining({ netCashFlowMinor: 6000000 }) }) }),
      })] }),
    ]));
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(toolDeclarations()).toHaveLength(6);
  });
});
