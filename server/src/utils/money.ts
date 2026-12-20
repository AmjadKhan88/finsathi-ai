/**
 * Safe money helpers.
 *
 * Every monetary value is an integer count of minor units (paisa), where
 * 1 PKR = 100 paisa. Decimal amounts are parsed as strings using digit
 * manipulation only — never floating-point multiplication — so values such as
 * "1250.50" become exactly 125050.
 *
 * These functions are pure and unit-tested; all financial calculations in the
 * backend must build on them.
 */

export const MINOR_UNITS_PER_UNIT = 100;

/** Maximum single-transaction amount: PKR 1,000,000,000.00. */
export const MAX_AMOUNT_MINOR = 100_000_000_000;

export interface ParseAmountOptions {
  /** Allow negative amounts (e.g. "-500.00" or "(500.00)"). Default false. */
  allowNegative?: boolean;
  /** Allow zero. Default false (transactions must be greater than zero). */
  allowZero?: boolean;
  /** Upper bound in minor units. Defaults to MAX_AMOUNT_MINOR. */
  maxMinor?: number;
}

export type ParseAmountResult = { ok: true; value: number } | { ok: false; error: string };

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer.`);
  }
}

/**
 * Parses a human-formatted decimal amount into integer minor units.
 *
 * Accepts: "1250", "1250.5", "1250.50", "1,250.50", "PKR 1,250", "Rs. 99.9",
 * "+250", and — when allowed — "-500.25" or "(500.25)".
 * Rejects: more than 2 decimals, malformed grouping, non-numeric text, and
 * values outside the configured bounds.
 */
export function parseAmountToMinor(input: string, options: ParseAmountOptions = {}): ParseAmountResult {
  const { allowNegative = false, allowZero = false, maxMinor = MAX_AMOUNT_MINOR } = options;

  if (!Number.isSafeInteger(maxMinor) || maxMinor < 1) {
    throw new RangeError('maxMinor must be a positive safe integer.');
  }

  let text = input.trim();
  if (text === '') return { ok: false, error: 'Amount is empty.' };

  let parenthesized = false;
  if (text.startsWith('(') || text.endsWith(')')) {
    if (!text.startsWith('(') || !text.endsWith(')')) {
      return { ok: false, error: 'Invalid amount format.' };
    }
    parenthesized = true;
    text = text.slice(1, -1).trim();
  }

  text = text.replace(/^(?:pkr|rs\.?)\s*/i, '');

  let signNegative = false;
  if (text.startsWith('-')) {
    signNegative = true;
    text = text.slice(1).trim();
  } else if (text.startsWith('+')) {
    text = text.slice(1).trim();
  }

  if (parenthesized && signNegative) return { ok: false, error: 'Invalid amount format.' };
  const negative = parenthesized || signNegative;

  if (text.includes(',')) {
    if (!/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text)) {
      return { ok: false, error: 'Invalid amount format.' };
    }
    text = text.replace(/,/g, '');
  }

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) {
    return { ok: false, error: 'Amount must be a number with up to 2 decimal places.' };
  }

  const integerPart = match[1] ?? '';
  const fractionPart = match[2] ?? '';

  const integerValue = Number(integerPart);
  if (!Number.isSafeInteger(integerValue)) return { ok: false, error: 'Amount is too large.' };

  const fractionValue =
    fractionPart.length === 1 ? Number(fractionPart) * 10 : fractionPart.length === 2 ? Number(fractionPart) : 0;

  const minor = integerValue * MINOR_UNITS_PER_UNIT + fractionValue;
  if (!Number.isSafeInteger(minor)) return { ok: false, error: 'Amount is too large.' };
  if (minor > maxMinor) return { ok: false, error: 'Amount exceeds the maximum allowed value.' };

  if (minor === 0) {
    if (!allowZero) return { ok: false, error: 'Amount must be greater than zero.' };
    return { ok: true, value: 0 };
  }

  if (negative) {
    if (!allowNegative) return { ok: false, error: 'Amount cannot be negative.' };
    return { ok: true, value: -minor };
  }

  return { ok: true, value: minor };
}

/**
 * Formats integer minor units as a grouped decimal string, e.g. 125050 -> "1,250.50".
 * Display helper only — never parse the result back for calculations.
 */
export function formatMinor(minor: number): string {
  assertSafeInteger(minor, 'minor');

  const negative = minor < 0;
  const absolute = Math.abs(minor);
  const units = Math.floor(absolute / MINOR_UNITS_PER_UNIT);
  const fraction = absolute % MINOR_UNITS_PER_UNIT;
  const grouped = String(units).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  return `${negative ? '-' : ''}${grouped}.${String(fraction).padStart(2, '0')}`;
}

/**
 * Formats integer minor units as a plain (ungrouped) decimal string,
 * e.g. 125050 -> "1250.50". Use this for API/model output that must round-trip
 * back through parseAmountToMinor.
 */
export function formatMinorPlain(minor: number): string {
  assertSafeInteger(minor, 'minor');

  const negative = minor < 0;
  const absolute = Math.abs(minor);
  const units = Math.floor(absolute / MINOR_UNITS_PER_UNIT);
  const fraction = absolute % MINOR_UNITS_PER_UNIT;

  return `${negative ? '-' : ''}${units}.${String(fraction).padStart(2, '0')}`;
}

/** Exact sum of integer minor units. Throws if any input or the total is not a safe integer. */
export function sumMinor(values: readonly number[]): number {
  let total = 0;

  for (const value of values) {
    assertSafeInteger(value, 'amountMinor');
    total += value;
    if (!Number.isSafeInteger(total)) {
      throw new RangeError('Total exceeds the safe integer range.');
    }
  }

  return total;
}

/**
 * Computes `part / whole * 100`, rounded half-up to `precision` decimal places
 * using exact integer arithmetic. Returns null when `whole` is zero.
 */
export function percentOf(part: number, whole: number, precision = 1): number | null {
  assertSafeInteger(part, 'part');
  assertSafeInteger(whole, 'whole');

  if (!Number.isInteger(precision) || precision < 0 || precision > 4) {
    throw new RangeError('precision must be an integer between 0 and 4.');
  }

  if (whole === 0) return null;

  const factor = 10 ** precision;
  const absPart = Math.abs(part);
  const absWhole = Math.abs(whole);

  // Round half-up on |part / whole * 100 * factor|:
  // floor((2 * absPart * 100 * factor + absWhole) / (2 * absWhole))
  const numerator = absPart * 100 * factor * 2 + absWhole;
  const denominator = absWhole * 2;

  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new RangeError('Values are too large for an exact percentage calculation.');
  }

  const rounded = Math.floor(numerator / denominator);
  const isNegative = part < 0 !== whole < 0;
  const signed = isNegative && rounded !== 0 ? -rounded : rounded;

  return signed / factor;
}
