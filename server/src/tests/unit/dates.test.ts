import { describe, expect, it } from 'vitest';
import {
  currentMonthKarachi,
  eachMonth,
  isIsoDate,
  isMonthKey,
  monthRange,
  shiftMonth,
  todayKarachi,
} from '../../utils/dates';

describe('Karachi calendar helpers', () => {
  it('resolves today in Asia/Karachi across UTC day boundaries', () => {
    expect(todayKarachi(new Date('2026-12-20T18:59:59Z'))).toBe('2026-12-20');
    expect(todayKarachi(new Date('2026-12-20T19:00:00Z'))).toBe('2026-12-21');
    expect(todayKarachi(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01-01');
  });

  it('resolves the current month in Asia/Karachi', () => {
    expect(currentMonthKarachi(new Date('2026-12-31T18:59:59Z'))).toBe('2026-12');
    expect(currentMonthKarachi(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01');
  });
});

describe('isIsoDate', () => {
  it.each(['2026-12-20', '2024-02-29', '2026-01-01', '2026-04-30'])('accepts %j', (value) => {
    expect(isIsoDate(value)).toBe(true);
  });

  it.each([
    '2026-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '2026-1-1',
    '20-12-2026',
    '',
    '2026-12-20T00:00:00Z',
    '1899-12-31',
  ])('rejects %j', (value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe('isMonthKey', () => {
  it.each(['2026-12', '2026-01', '2024-02'])('accepts %j', (value) => {
    expect(isMonthKey(value)).toBe(true);
  });

  it.each(['2026-13', '2026-00', '2026-1', '202612', '', '2026-12-01', '1899-12'])(
    'rejects %j',
    (value) => {
      expect(isMonthKey(value)).toBe(false);
    },
  );
});

describe('monthRange', () => {
  it('returns inclusive first and last dates', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2024-02')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(monthRange('2026-04')).toEqual({ from: '2026-04-01', to: '2026-04-30' });
  });

  it('throws for invalid month keys', () => {
    expect(() => monthRange('2026-13')).toThrow(RangeError);
    expect(() => monthRange('December')).toThrow(RangeError);
  });
});

describe('shiftMonth', () => {
  it('moves across year boundaries in both directions', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-03', -13)).toBe('2025-02');
    expect(shiftMonth('2026-06', 0)).toBe('2026-06');
    expect(shiftMonth('2026-12', 12)).toBe('2027-12');
  });

  it('validates inputs', () => {
    expect(() => shiftMonth('2026-12', 1.5)).toThrow(RangeError);
    expect(() => shiftMonth('2026-00', 1)).toThrow(RangeError);
  });
});

describe('eachMonth', () => {
  it('returns ascending month keys ending at endMonth', () => {
    expect(eachMonth('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(eachMonth('2026-12', 1)).toEqual(['2026-12']);
  });

  it('validates count and month', () => {
    expect(() => eachMonth('2026-12', 0)).toThrow(RangeError);
    expect(() => eachMonth('2026-12', 121)).toThrow(RangeError);
    expect(() => eachMonth('2026-12', 1.5)).toThrow(RangeError);
    expect(() => eachMonth('2026-13', 3)).toThrow(RangeError);
  });
});
