import { describe, expect, it } from 'vitest';
import {
  MAX_AMOUNT_MINOR,
  formatMinor,
  formatMinorPlain,
  parseAmountToMinor,
  percentOf,
  sumMinor,
} from '../../utils/money';

describe('parseAmountToMinor', () => {
  it.each([
    ['1250', 125000],
    ['1250.5', 125050],
    ['1250.50', 125050],
    ['1,250.50', 125050],
    ['PKR 1,250', 125000],
    ['Rs. 99.9', 9990],
    ['  +250.00  ', 25000],
    ['0.01', 1],
    ['1000000000', MAX_AMOUNT_MINOR],
  ])('parses %j into %i minor units', (input, expected) => {
    expect(parseAmountToMinor(input)).toEqual({ ok: true, value: expected });
  });

  it('parses negative amounts only when allowed', () => {
    expect(parseAmountToMinor('-500.25', { allowNegative: true })).toEqual({ ok: true, value: -50025 });
    expect(parseAmountToMinor('(500.25)', { allowNegative: true })).toEqual({ ok: true, value: -50025 });
    expect(parseAmountToMinor('(PKR 1,000)', { allowNegative: true })).toEqual({ ok: true, value: -100000 });
    expect(parseAmountToMinor('-500.25')).toEqual({ ok: false, error: 'Amount cannot be negative.' });
    expect(parseAmountToMinor('(500.25)')).toEqual({ ok: false, error: 'Amount cannot be negative.' });
  });

  it('parses zero only when allowed', () => {
    expect(parseAmountToMinor('0', { allowZero: true })).toEqual({ ok: true, value: 0 });
    expect(parseAmountToMinor('0.00', { allowZero: true })).toEqual({ ok: true, value: 0 });
    expect(parseAmountToMinor('0').ok).toBe(false);
    expect(parseAmountToMinor('0.00').ok).toBe(false);
  });

  it.each([
    '',
    '   ',
    'abc',
    '12.345',
    '1,2,3',
    '12,34',
    '.50',
    '12.',
    '1.2.3',
    '--5',
    '(500',
    '500)',
    '(-500)',
    '1 000',
    '1e5',
    'PKR',
  ])('rejects malformed input %j', (input) => {
    const result = parseAmountToMinor(input, { allowNegative: true });
    expect(result.ok).toBe(false);
  });

  it('enforces the default and custom maximum', () => {
    expect(parseAmountToMinor('1000000000.01')).toEqual({
      ok: false,
      error: 'Amount exceeds the maximum allowed value.',
    });
    expect(parseAmountToMinor('999999999999999999999999').ok).toBe(false);
    expect(parseAmountToMinor('50.00', { maxMinor: 5000 })).toEqual({ ok: true, value: 5000 });
    expect(parseAmountToMinor('50.01', { maxMinor: 5000 }).ok).toBe(false);
    expect(() => parseAmountToMinor('10', { maxMinor: 0 })).toThrow(RangeError);
  });
});

describe('formatMinor', () => {
  it.each([
    [125050, '1,250.50'],
    [0, '0.00'],
    [5, '0.05'],
    [100, '1.00'],
    [-50025, '-500.25'],
    [1234567890, '12,345,678.90'],
    [MAX_AMOUNT_MINOR, '1,000,000,000.00'],
  ])('formats %i as %j', (minor, expected) => {
    expect(formatMinor(minor)).toBe(expected);
  });

  it('rejects non-integer input', () => {
    expect(() => formatMinor(12.5)).toThrow(RangeError);
    expect(() => formatMinor(Number.NaN)).toThrow(RangeError);
  });
});

describe('formatMinorPlain', () => {
  it.each([
    [125050, '1250.50'],
    [0, '0.00'],
    [5, '0.05'],
    [100, '1.00'],
    [-50025, '-500.25'],
    [1234567890, '12345678.90'],
    [MAX_AMOUNT_MINOR, '1000000000.00'],
  ])('formats %i as %j', (minor, expected) => {
    expect(formatMinorPlain(minor)).toBe(expected);
  });

  it('round-trips through parseAmountToMinor and rejects non-integer input', () => {
    expect(parseAmountToMinor(formatMinorPlain(125050))).toEqual({ ok: true, value: 125050 });
    expect(() => formatMinorPlain(12.5)).toThrow(RangeError);
    expect(() => formatMinorPlain(Number.NaN)).toThrow(RangeError);
  });
});

describe('sumMinor', () => {
  it('sums integers exactly', () => {
    expect(sumMinor([])).toBe(0);
    expect(sumMinor([100, 250, -50])).toBe(300);
    expect(sumMinor([1, 1, 1])).toBe(3);
  });

  it('rejects non-integer and unsafe totals', () => {
    expect(() => sumMinor([1.5])).toThrow(RangeError);
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
  });
});

describe('percentOf', () => {
  it('computes rounded percentages with half-up rounding', () => {
    expect(percentOf(1, 4)).toBe(25);
    expect(percentOf(1, 3)).toBe(33.3);
    expect(percentOf(2, 3)).toBe(66.7);
    expect(percentOf(125000, 500000)).toBe(25);
    expect(percentOf(1, 3, 2)).toBe(33.33);
    expect(percentOf(1, 8, 0)).toBe(13);
    expect(percentOf(5, 1000, 0)).toBe(1);
    expect(percentOf(1, 200)).toBe(0.5);
    expect(percentOf(0, 100)).toBe(0);
  });

  it('returns null when the whole is zero', () => {
    expect(percentOf(1, 0)).toBeNull();
    expect(percentOf(0, 0)).toBeNull();
  });

  it('preserves signs', () => {
    expect(percentOf(-1, 4)).toBe(-25);
    expect(percentOf(1, -4)).toBe(-25);
    expect(percentOf(-1, -4)).toBe(25);
    expect(percentOf(-1, 3)).toBe(-33.3);
  });

  it('validates precision and inputs', () => {
    expect(() => percentOf(1, 4, -1)).toThrow(RangeError);
    expect(() => percentOf(1, 4, 5)).toThrow(RangeError);
    expect(() => percentOf(1, 4, 1.5)).toThrow(RangeError);
    expect(() => percentOf(1.5, 4)).toThrow(RangeError);
  });
});
