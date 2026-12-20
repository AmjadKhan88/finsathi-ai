/**
 * Display-only formatters for PKR amounts.
 *
 * The backend stores and calculates every amount in integer minor units
 * (paisa, where 1 PKR = 100 paisa) and remains the single source of truth for
 * all financial math. These helpers only turn those integers into labels.
 */

const MINOR_UNITS_PER_UNIT = 100;

function groupWhole(value: number): string {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function splitMinor(minor: number): { negative: boolean; units: number; paisa: number } {
  const safe = Number.isFinite(minor) ? Math.round(minor) : 0;
  const absolute = Math.abs(safe);
  return {
    negative: safe < 0,
    units: Math.floor(absolute / MINOR_UNITS_PER_UNIT),
    paisa: absolute % MINOR_UNITS_PER_UNIT,
  };
}

export interface FormatPkrOptions {
  /** Always show two decimal places (paisa). Defaults to true when paisa is non-zero. */
  showDecimals?: boolean;
  /** Prefix positive values with "+" (useful for income and deltas). */
  showSign?: boolean;
}

/** Formats integer minor units as `PKR 1,250.50`. */
export function formatPkr(minor: number, options: FormatPkrOptions = {}): string {
  const { showDecimals = false, showSign = false } = options;
  const { negative, units, paisa } = splitMinor(minor);
  const includeDecimals = showDecimals || paisa !== 0;
  const amount = includeDecimals
    ? `${groupWhole(units)}.${String(paisa).padStart(2, "0")}`
    : groupWhole(units);
  const sign = negative ? "-" : showSign && units + paisa > 0 ? "+" : "";
  return `${sign}PKR ${amount}`;
}

/** Compact label for chart axes, e.g. `PKR 3.1M` or `PKR 250k`. */
export function formatPkrCompact(minor: number): string {
  const { negative, units, paisa } = splitMinor(minor);
  const value = units + paisa / MINOR_UNITS_PER_UNIT;
  const sign = negative ? "-" : "";

  if (value >= 10_000_000) return `${sign}PKR ${(value / 10_000_000).toFixed(1)}Cr`;
  if (value >= 100_000) return `${sign}PKR ${(value / 100_000).toFixed(1)}L`;
  if (value >= 1_000) return `${sign}PKR ${Math.round(value / 1_000)}k`;
  const fraction = paisa === 0 ? "" : `.${String(paisa).padStart(2, "0")}`;
  return `${sign}PKR ${groupWhole(value)}${fraction}`;
}

/**
 * Formats a percentage that the backend already rounded (for example a savings
 * rate of 66.4), e.g. `66.4%`. Never used for calculations.
 */
export function formatPct(value: number): string {
  return `${value}%`;
}

/** Formats an ISO `YYYY-MM-DD` calendar date, e.g. `18 Dec 2026`. */
export function formatCalendarDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;

  // Construct in UTC so the label never shifts by a day with the viewer's timezone.
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** Formats an ISO timestamp in Pakistan Standard Time, e.g. `20 Dec 2026, 10:15 PKT`. */
export function formatKarachiDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;

  return `${new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Karachi",
  }).format(date)} PKT`;
}

/** Human-friendly label for database status values reported by `GET /api/health`. */
export function formatDatabaseStatus(status: string): string {
  switch (status) {
    case "connected":
      return "Connected";
    case "connecting":
      return "Connecting";
    case "disconnecting":
      return "Disconnecting";
    case "not_configured":
      return "Not configured";
    default:
      return "Disconnected";
  }
}
