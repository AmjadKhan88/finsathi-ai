/**
 * Calendar helpers for PKR financial periods on the client.
 *
 * These mirror the backend's `YYYY-MM-DD` / `YYYY-MM` conventions. "Today" and
 * the current month are resolved in Asia/Karachi so the UI agrees with the
 * server regardless of the viewer's device timezone. No financial arithmetic
 * happens here — only date labels and period ranges sent to the API.
 */

const karachiDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** True for a month input value shaped `YYYY-MM` with a real month (01–12). */
export function isMonthKey(value: string): boolean {
  const match = MONTH_KEY_PATTERN.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

/** True for a date input value shaped `YYYY-MM-DD`. */
export function isIsoDate(value: string): boolean {
  return ISO_DATE_PATTERN.test(value);
}

/** Today's calendar date in Asia/Karachi as `YYYY-MM-DD`. */
export function todayKarachi(now: Date = new Date()): string {
  return karachiDateFormatter.format(now);
}

/** The current month in Asia/Karachi as `YYYY-MM`. */
export function currentMonthKarachi(now: Date = new Date()): string {
  return todayKarachi(now).slice(0, 7);
}

/** First and last calendar dates of a `YYYY-MM` month. */
export function monthRange(month: string): { from: string; to: string } {
  const match = MONTH_KEY_PATTERN.exec(month);
  if (!match) {
    throw new RangeError(`Invalid month "${month}". Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    from: `${year}-${pad2(monthNumber)}-01`,
    to: `${year}-${pad2(monthNumber)}-${pad2(lastDay)}`,
  };
}

/** Moves a `YYYY-MM` month key by `delta` months (positive or negative). */
export function shiftMonth(month: string, delta: number): string {
  const match = MONTH_KEY_PATTERN.exec(month);
  if (!match) {
    throw new RangeError(`Invalid month "${month}". Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  const total = year * 12 + (monthNumber - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (((total % 12) + 12) % 12) + 1;
  return `${String(nextYear).padStart(4, "0")}-${pad2(nextMonth)}`;
}

function monthToUtcDate(month: string): Date {
  const match = MONTH_KEY_PATTERN.exec(month);
  if (!match) return new Date(Date.UTC(2000, 0, 1));
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
}

/** Full month label, e.g. `2026-12` → `December 2026`. */
export function formatMonthLabel(month: string): string {
  if (!isMonthKey(month)) return month;
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(monthToUtcDate(month));
}

/** Short month label, e.g. `2026-12` → `Dec` (optionally `Dec ’26`). */
export function formatMonthShort(month: string, includeYear = false): string {
  if (!isMonthKey(month)) return month;
  const date = monthToUtcDate(month);
  const short = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(date);
  if (!includeYear) return short;
  return `${short} ’${month.slice(2, 4)}`;
}
