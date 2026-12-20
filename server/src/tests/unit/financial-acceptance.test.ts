import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { calculateBalanceMinor, calculateSavingsRatePct } from '../../services/finance/calculations';
import { parseAmountToMinor } from '../../utils/money';
import { parseCsvBuffer } from '../../services/imports/csvParser';
import { detectCsvColumnMapping, normalizeCsvRow } from '../../services/imports/normalize';

describe('financial acceptance examples', () => {
  it('preserves paisa when calculating recorded net cash flow', () => {
    const income = parseAmountToMinor('85000.25');
    const expense = parseAmountToMinor('36700.50');
    expect(income.ok).toBe(true);
    expect(expense.ok).toBe(true);
    if (!income.ok || !expense.ok) throw new Error('Expected valid monetary inputs.');
    expect(calculateBalanceMinor(income.value, expense.value)).toBe(4_829_975);
    expect(calculateSavingsRatePct(income.value, expense.value)).toBe(56.8);
  });

  it('keeps a deficit visible and leaves the rate undefined without income', () => {
    expect(calculateBalanceMinor(0, 250_050)).toBe(-250_050);
    expect(calculateSavingsRatePct(0, 250_050)).toBeNull();
  });

  it('rejects amounts with more precision than paisa', () => {
    expect(parseAmountToMinor('10.001').ok).toBe(false);
  });

  it('normalizes the supplied fictional demo statement', () => {
    const csv = parseCsvBuffer(readFileSync(new URL('../../../../demo-data/sample-statement.csv', import.meta.url)));
    const mapping = detectCsvColumnMapping(csv.headers);
    expect(mapping).not.toBeNull();
    if (!mapping) throw new Error('Expected a recognized demo statement format.');
    expect(csv.rows.map((row, index) => normalizeCsvRow(row, index + 1, mapping))).toMatchObject([
      { type: 'expense', amountMinor: 180000, status: 'ready' },
      { type: 'income', amountMinor: 1250000, status: 'ready' },
      { type: 'expense', amountMinor: 245050, status: 'ready' },
    ]);
  });
});
