import { percentOf } from '../../utils/money';

/**
 * Pure financial calculations over integer minor units (paisa).
 *
 * Nothing here touches the database or floating-point multiplication:
 * amounts are safe integers, and percentages are rounded half-up with exact
 * integer arithmetic. These helpers are unit-tested directly and are the only
 * place where financial formulas are defined; services, API routes, and any
 * future AI tools reuse them.
 */

function assertMinor(
  value: number,
  label: string,
  options: { allowNegative?: boolean } = {},
): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer number of paisa.`);
  }
  if (!options.allowNegative && value < 0) {
    throw new RangeError(`${label} cannot be negative.`);
  }
}

/**
 * Balance = Total Income − Total Expenses.
 * May be negative when expenses exceed income.
 */
export function calculateBalanceMinor(incomeMinor: number, expensesMinor: number): number {
  assertMinor(incomeMinor, 'incomeMinor');
  assertMinor(expensesMinor, 'expensesMinor');

  const balance = incomeMinor - expensesMinor;
  if (!Number.isSafeInteger(balance)) {
    throw new RangeError('Balance exceeds the safe integer range.');
  }
  return balance;
}

/** Net recorded cash flow for a period: inflows − outflows. */
export function calculateNetCashFlowMinor(inflowMinor: number, outflowMinor: number): number {
  return calculateBalanceMinor(inflowMinor, outflowMinor);
}

/**
 * Savings Rate = (Income − Expenses) / Income × 100.
 *
 * Rounded half-up to one decimal place using integer arithmetic. Returns
 * `null` when there is no income in the period (the rate is undefined,
 * including income = expenses = 0). A negative result means spending exceeded
 * income; `0` means every rupee of income was spent.
 */
export function calculateSavingsRatePct(incomeMinor: number, expensesMinor: number): number | null {
  assertMinor(incomeMinor, 'incomeMinor');
  assertMinor(expensesMinor, 'expensesMinor');

  if (incomeMinor === 0) return null;

  const balanceMinor = incomeMinor - expensesMinor;
  return percentOf(balanceMinor, incomeMinor, 1);
}

/**
 * Share of a whole as a percentage, rounded half-up to one decimal place.
 * Returns `null` when the whole is zero.
 */
export function calculateSharePct(partMinor: number, wholeMinor: number): number | null {
  assertMinor(partMinor, 'partMinor');
  assertMinor(wholeMinor, 'wholeMinor');
  return percentOf(partMinor, wholeMinor, 1);
}

/** Formats a savings-rate percentage for round-trip-safe display (1 decimal max, no grouping). */
export function formatRatePct(ratePct: number): string {
  if (!Number.isFinite(ratePct)) throw new RangeError('ratePct must be finite.');
  return String(Math.round(ratePct * 10) / 10);
}
