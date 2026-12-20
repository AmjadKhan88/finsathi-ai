import { describe, expect, it } from 'vitest';
import type { Content } from '@google/genai';
import { generateGeminiTurn } from '../../services/ai/geminiClient';
import { toolDeclarations } from '../../services/ai/financialTools';

// This opt-in test sends only synthetic data to Gemini and may incur API usage.
describe.skipIf(process.env.RUN_LIVE_GEMINI_TESTS !== '1')('Gemini live function calling', () => {
  it('receives a function call and returns its result to Gemini', async () => {
    const declarations = toolDeclarations().filter(d => d.name === 'getFinancialSummary');
    const contents: Content[] = [{ role: 'user', parts: [{ text:
      'Summarize recorded income and expenses for workspace 657f1f77bcf86cd799439011 from 2026-12-01 to 2026-12-31.' }] }];
    const signal = AbortSignal.timeout(60_000);
    const first = await generateGeminiTurn(contents, declarations, signal, true);
    expect(first.calls.length).toBeGreaterThan(0);
    const call = first.calls[0]!;
    expect(call.name).toBe('getFinancialSummary');
    contents.push(first.content, { role: 'user', parts: [{ functionResponse: {
      name: call.name, ...(call.id ? { id: call.id } : {}),
      response: { result: { incomeMinor: 1000000, expensesMinor: 250000, netCashFlowMinor: 750000,
        transactionCount: 2, startDate: '2026-12-01', endDate: '2026-12-31' } },
    } }] });
    const second = await generateGeminiTurn(contents, [], signal, false);
    expect(second.text.length).toBeGreaterThan(0);
  }, 70_000);
});
