/**
 * Date helpers for financial periods.
 *
 * Calendar dates are exchanged and stored as `YYYY-MM-DD` strings and months
 * as `YYYY-MM` strings. "Today" and the current month are always resolved in
 * Asia/Karachi (PKT, UTC+5) so month boundaries never drift with server
 * timezones or UTC offsets.
 */

export const APP_TIME_ZONE = 'Asia/Karachi';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})$/;

const karachiDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Returns today's calendar date in Asia/Karachi as `YYYY-MM-DD`. */
export function todayKarachi(now: Date = new Date()): string {
  const parts = karachiDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

/** Returns the current month in Asia/Karachi as `YYYY-MM`. */
export function currentMonthKarachi(now: Date = new Date()): string {
  return todayKarachi(now).slice(0, 7);
}

/** True when `value` is a real calendar date formatted as `YYYY-MM-DD`. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return false;

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

/** True when `value` is a month key formatted as `YYYY-MM`. */
export function isMonthKey(value: string): boolean {
  const match = MONTH_KEY_PATTERN.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  return year >= 1900 && year <= 2999 && month >= 1 && month <= 12;
}

function splitMonthKey(month: string): { year: number; month: number } {
  if (!isMonthKey(month)) {
    throw new RangeError(`Invalid month key "${month}". Expected YYYY-MM.`);
  }
  return { year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) };
}

/** Returns the inclusive first and last calendar dates of a month. */
export function monthRange(month: string): { from: string; to: string } {
  const { year, month: monthNumber } = splitMonthKey(month);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  return {
    from: `${year}-${pad2(monthNumber)}-01`,
    to: `${year}-${pad2(monthNumber)}-${pad2(lastDay)}`,
  };
}

/** Moves a month key by `delta` months (positive or negative). */
export function shiftMonth(month: string, delta: number): string {
  if (!Number.isInteger(delta)) throw new RangeError('delta must be an integer.');

  const { year, month: monthNumber } = splitMonthKey(month);
  const totalMonths = year * 12 + (monthNumber - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (((totalMonths % 12) + 12) % 12) + 1;

  return `${String(nextYear).padStart(4, '0')}-${pad2(nextMonth)}`;
}

/**
 * Returns the last `count` month keys in ascending order, ending at `endMonth`.
 * Example: eachMonth('2026-02', 3) -> ['2025-12', '2026-01', '2026-02'].
 */
export function eachMonth(endMonth: string, count: number): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 120) {
    throw new RangeError('count must be an integer between 1 and 120.');
  }

  splitMonthKey(endMonth);

  const months: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    months.push(shiftMonth(endMonth, -offset));
  }
  return months;
}
