import { describe, expect, it } from 'vitest';
import {
  calculateBalanceMinor,
  calculateNetCashFlowMinor,
  calculateSavingsRatePct,
  calculateSharePct,
  formatRatePct,
} from '../../services/finance/calculations';

/**
 * Pure financial formulas. All amounts are integer paisa, so these tests use
 * exact integer expectations (no floating-point tolerances).
 */
describe('calculateBalanceMinor (Total Income − Total Expenses)', () => {
  it('returns a positive balance when income exceeds expenses', () => {
    expect(calculateBalanceMinor(500_000, 300_000)).toBe(200_000);
  });

  it('returns a negative balance when expenses exceed income', () => {
    expect(calculateBalanceMinor(100_000, 250_050)).toBe(-150_050);
  });

  it('returns zero for equal income and expenses, or when both are zero', () => {
    expect(calculateBalanceMinor(123_456, 123_456)).toBe(0);
    expect(calculateBalanceMinor(0, 0)).toBe(0);
  });

  it('handles large paisa values within the safe integer range', () => {
    expect(calculateBalanceMinor(100_000_000_000, 1)).toBe(99_999_999_999);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid input %p',
    (invalid) => {
      expect(() => calculateBalanceMinor(invalid, 0)).toThrow(RangeError);
      expect(() => calculateBalanceMinor(0, invalid)).toThrow(RangeError);
    },
  );
});

describe('calculateNetCashFlowMinor', () => {
  it('is inflows minus outflows and may be negative', () => {
    expect(calculateNetCashFlowMinor(80_000, 30_000)).toBe(50_000);
    expect(calculateNetCashFlowMinor(30_000, 80_000)).toBe(-50_000);
    expect(calculateNetCashFlowMinor(0, 0)).toBe(0);
  });
});

describe('calculateSavingsRatePct ((Income − Expenses) / Income × 100)', () => {
  it('computes a normal savings rate', () => {
    // 100,000 income, 25,000 expenses → 75,000 / 100,000 = 75.0%
    expect(calculateSavingsRatePct(10_000_000, 2_500_000)).toBe(75);
  });

  it('returns 100 when there are no expenses', () => {
    expect(calculateSavingsRatePct(500_001, 0)).toBe(100);
  });

  it('returns 0 when every rupee of income was spent', () => {
    expect(calculateSavingsRatePct(500_000, 500_000)).toBe(0);
  });

  it('returns null when income is zero (rate is undefined), even with expenses', () => {
    expect(calculateSavingsRatePct(0, 0)).toBeNull();
    expect(calculateSavingsRatePct(0, 50_000)).toBeNull();
  });

  it('returns a negative rate when expenses exceed income', () => {
    // (3,000 − 4,000) / 3,000 × 100 = −33.333… → −33.3
    expect(calculateSavingsRatePct(300_000, 400_000)).toBe(-33.3);
    // −25,000.25 on 50,000 income = −50.0005% → −50.0
    expect(calculateSavingsRatePct(5_000_000, 7_500_025)).toBe(-50);
  });

  it('rounds half-up to one decimal place using exact integer arithmetic', () => {
    // 200 / 300 × 100 = 66.666… → 66.7
    expect(calculateSavingsRatePct(30_000, 10_000)).toBe(66.7);
    // 3,000 / 2,000,000 × 100 = 0.15% exactly → 0.2 (half-up)
    expect(calculateSavingsRatePct(2_000_000, 1_997_000)).toBe(0.2);
    // 1,000 / 2,000,000 × 100 = 0.05% exactly → 0.1 (half-up)
    expect(calculateSavingsRatePct(2_000_000, 1_999_000)).toBe(0.1);
    // −0.001% rounds to zero, and must not be negative zero
    const tinyNegative = calculateSavingsRatePct(10_000_000, 10_000_001);
    expect(tinyNegative).toBe(0);
    expect(Object.is(tinyNegative, -0)).toBe(false);
  });

  it('never produces values like 0.30000000000000004 from decimal inputs', () => {
    // 0.30 income − 0.10 expenses = 0.20 → 66.666…% → 66.7
    expect(calculateSavingsRatePct(30, 10)).toBe(66.7);
  });

  it('rejects negative or non-integer income and expenses', () => {
    expect(() => calculateSavingsRatePct(-1, 100)).toThrow(RangeError);
    expect(() => calculateSavingsRatePct(100, -1)).toThrow(RangeError);
    expect(() => calculateSavingsRatePct(100.5, 10)).toThrow(RangeError);
    expect(() => calculateSavingsRatePct(Number.NaN, 10)).toThrow(RangeError);
  });
});

describe('calculateSharePct', () => {
  it('computes a category share of the total', () => {
    expect(calculateSharePct(60_000, 100_000)).toBe(60);
    expect(calculateSharePct(33_333, 100_000)).toBe(33.3);
    expect(calculateSharePct(1, 8)).toBe(12.5);
    expect(calculateSharePct(0, 100_000)).toBe(0);
  });

  it('returns null when the total is zero', () => {
    expect(calculateSharePct(0, 0)).toBeNull();
  });

  it('rejects invalid inputs', () => {
    expect(() => calculateSharePct(-1, 100)).toThrow(RangeError);
    expect(() => calculateSharePct(100, -1)).toThrow(RangeError);
    expect(() => calculateSharePct(10.5, 100)).toThrow(RangeError);
  });
});

describe('formatRatePct', () => {
  it('formats one-decimal rates without trailing zeros', () => {
    expect(formatRatePct(75)).toBe('75');
    expect(formatRatePct(66.7)).toBe('66.7');
    expect(formatRatePct(-33.3)).toBe('-33.3');
    expect(formatRatePct(0)).toBe('0');
  });

  it('rejects non-finite values', () => {
    expect(() => formatRatePct(Number.NaN)).toThrow(RangeError);
    expect(() => formatRatePct(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
