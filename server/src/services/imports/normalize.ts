import { randomUUID } from 'node:crypto';
import type {
  ImportColumnMapping,
  ImportDateFormat,
  ImportRowItem,
} from '../../models/Import';
import type { TransactionType } from '../../models/Transaction';
import { isIsoDate } from '../../utils/dates';
import { parseAmountToMinor } from '../../utils/money';

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const DATE_HEADER_ALIASES = [
  'date',
  'transaction date',
  'txn date',
  'posting date',
  'value date',
  'trans date',
  'booking date',
];

const DESCRIPTION_HEADER_ALIASES = [
  'description',
  'details',
  'narration',
  'particulars',
  'memo',
  'remarks',
  'narrative',
  'transaction details',
  'merchant',
];

const AMOUNT_HEADER_ALIASES = ['amount', 'amt', 'transaction amount', 'value'];

const DEBIT_HEADER_ALIASES = ['debit', 'withdrawal', 'withdrawals', 'dr', 'debit amount', 'paid out', 'outflow'];

const CREDIT_HEADER_ALIASES = ['credit', 'deposit', 'deposits', 'cr', 'credit amount', 'paid in', 'inflow'];

const TYPE_HEADER_ALIASES = ['type', 'transaction type', 'dr/cr', 'drcr', 'direction', 'kind'];

const CATEGORY_HEADER_ALIASES = ['category', 'cat', 'group'];

const REFERENCE_HEADER_ALIASES = [
  'reference',
  'ref',
  'ref no',
  'reference no',
  'reference number',
  'txn ref',
  'transaction id',
  'cheque no',
  'instrument no',
  'utr',
];

const CATEGORY_KEYWORDS: Array<{ category: string; type?: TransactionType; keywords: string[] }> = [
  {
    category: 'Salary',
    type: 'income',
    keywords: ['salary', 'payroll', 'stipend', 'wages', 'paycheck'],
  },
  {
    category: 'Freelance',
    type: 'income',
    keywords: ['freelance', 'upwork', 'fiverr', 'retainer', 'consulting', 'client payment'],
  },
  {
    category: 'Sales',
    type: 'income',
    keywords: ['sales', 'invoice', 'pos settlement', 'merchant payout', 'revenue'],
  },
  {
    category: 'Groceries',
    type: 'expense',
    keywords: ['grocery', 'groceries', 'imtiaz', 'carrefour', 'metro', 'al-fatah', 'naheed', 'supermarket', 'mart'],
  },
  {
    category: 'Dining',
    type: 'expense',
    keywords: ['restaurant', 'cafe', 'coffee', 'foodpanda', 'kfc', 'mcdonald', 'pizza', 'dinner', 'lunch', 'bakery'],
  },
  {
    category: 'Transport',
    type: 'expense',
    keywords: ['uber', 'careem', 'indrive', 'fuel', 'petrol', 'pso', 'shell', 'total parco', 'parking', 'toll'],
  },
  {
    category: 'Utilities',
    type: 'expense',
    keywords: ['k-electric', 'kelectric', 'lesco', 'iesco', 'sui gas', 'ssgc', 'sngpl', 'ptcl', 'nayatel', 'jazz', 'telenor', 'zong', 'ufone', 'electricity', 'internet', 'bill payment'],
  },
  {
    category: 'Rent',
    type: 'expense',
    keywords: ['rent', 'lease', 'tenancy', 'landlord'],
  },
  {
    category: 'Healthcare',
    type: 'expense',
    keywords: ['pharmacy', 'hospital', 'clinic', 'medical', 'doctor', 'lab', 'chughtai', 'aga khan'],
  },
  {
    category: 'Shopping',
    type: 'expense',
    keywords: ['daraz', 'amazon', 'store', 'apparel', 'mall', 'electronics'],
  },
];

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function findMatchingHeader(headers: readonly string[], aliases: readonly string[]): string | null {
  const normalizedMap = new Map<string, string>();
  for (const header of headers) {
    const key = normalizeHeader(header);
    if (!normalizedMap.has(key)) normalizedMap.set(key, header);
  }

  for (const alias of aliases) {
    const exact = normalizedMap.get(alias);
    if (exact) return exact;
  }

  for (const header of headers) {
    const normalized = normalizeHeader(header);
    // Accept currency suffixes such as "Debit (PKR)" without matching
    // unrelated headers such as "Value Date" as an amount column.
    const withoutCurrency = normalized.replace(/\s+\(?\b(pkr|usd|eur|gbp|inr|aed)\b\)?$/, '');
    if (aliases.includes(withoutCurrency)) {
      return header;
    }
  }

  return null;
}

/**
 * Attempts to detect common bank/wallet CSV column arrangements such as:
 * - Date,Description,Debit,Credit
 * - Date,Description,Amount,Type
 * - Transaction Date,Details,Withdrawal,Deposit
 */
export function detectCsvColumnMapping(headers: readonly string[]): ImportColumnMapping | null {
  const dateColumn = findMatchingHeader(headers, DATE_HEADER_ALIASES);
  const descriptionColumn = findMatchingHeader(headers, DESCRIPTION_HEADER_ALIASES);

  if (!dateColumn || !descriptionColumn) return null;

  const debitColumn = findMatchingHeader(headers, DEBIT_HEADER_ALIASES);
  const creditColumn = findMatchingHeader(headers, CREDIT_HEADER_ALIASES);
  const amountColumn = findMatchingHeader(headers, AMOUNT_HEADER_ALIASES);
  const typeColumn = findMatchingHeader(headers, TYPE_HEADER_ALIASES);
  const categoryColumn = findMatchingHeader(headers, CATEGORY_HEADER_ALIASES);
  const referenceColumn = findMatchingHeader(headers, REFERENCE_HEADER_ALIASES);

  if (debitColumn && creditColumn) {
    return {
      dateColumn,
      descriptionColumn,
      debitColumn,
      creditColumn,
      amountColumn: null,
      typeColumn,
      categoryColumn,
      referenceColumn,
      dateFormat: 'auto',
    };
  }

  if (amountColumn) {
    return {
      dateColumn,
      descriptionColumn,
      amountColumn,
      debitColumn: null,
      creditColumn: null,
      typeColumn,
      categoryColumn,
      referenceColumn,
      dateFormat: 'auto',
    };
  }

  return null;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function buildIsoDateIfValid(year: number, month: number, day: number): string | null {
  const candidate = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
  return isIsoDate(candidate) ? candidate : null;
}

function expandTwoDigitYear(year: number): number {
  return year < 100 ? (year >= 70 ? 1900 + year : 2000 + year) : year;
}

/**
 * Parses common bank statement date formats into a strict `YYYY-MM-DD`
 * calendar date string, or returns null if invalid.
 */
export function parseStatementDate(raw: string, format: ImportDateFormat = 'auto'): string | null {
  const text = raw.trim();
  if (!text) return null;

  // Strip optional trailing time component e.g. "2026-12-01 14:30:00" or "2026-12-01T14:30:00Z"
  const datePart = text.split(/[T\s]+(?=\d{1,2}:\d{2})/)[0]?.trim() ?? text;

  // 1. ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(datePart);
  if (isoMatch) {
    const candidate = buildIsoDateIfValid(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
    );
    if (candidate) return candidate;
    if (format === 'YYYY-MM-DD') return null;
  }

  if (format === 'YYYY-MM-DD') return null;

  // 2. Named month formats: "01 Dec 2026", "01-Dec-2026", "Dec 01, 2026"
  const dayMonthNameYear = /^(\d{1,2})[\s/-]([A-Za-z]{3,9})[\s,/-](\d{2,4})$/.exec(datePart);
  if (dayMonthNameYear) {
    const month = MONTH_NAMES[(dayMonthNameYear[2] ?? '').toLowerCase()];
    if (month) {
      return buildIsoDateIfValid(
        expandTwoDigitYear(Number(dayMonthNameYear[3])),
        month,
        Number(dayMonthNameYear[1]),
      );
    }
  }

  const monthNameDayYear = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})$/.exec(datePart);
  if (monthNameDayYear) {
    const month = MONTH_NAMES[(monthNameDayYear[1] ?? '').toLowerCase()];
    if (month) {
      return buildIsoDateIfValid(
        expandTwoDigitYear(Number(monthNameDayYear[3])),
        month,
        Number(monthNameDayYear[2]),
      );
    }
  }

  // 3. Slash/dash numeric: DD/MM/YYYY or MM/DD/YYYY
  const numericMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(datePart);
  if (!numericMatch) return null;

  const first = Number(numericMatch[1]);
  const second = Number(numericMatch[2]);
  const year = expandTwoDigitYear(Number(numericMatch[3]));

  if (format === 'DD/MM/YYYY') {
    return buildIsoDateIfValid(year, second, first);
  }
  if (format === 'MM/DD/YYYY') {
    return buildIsoDateIfValid(year, first, second);
  }

  // Auto: Pakistani / international default is DD/MM/YYYY unless first <= 12 and second > 12.
  if (first > 12) {
    return buildIsoDateIfValid(year, second, first);
  }
  if (second > 12) {
    return buildIsoDateIfValid(year, first, second);
  }
  return buildIsoDateIfValid(year, second, first);
}

/** Suggests a tidy category from description and transaction type. */
export function suggestCategory(description: string, type: TransactionType | null): string {
  const lower = description.toLowerCase();
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.type && type && rule.type !== type) continue;
    if (rule.keywords.some((keyword) => lower.includes(keyword))) {
      return rule.category;
    }
  }

  if (type === 'income') return 'Other Income';
  if (type === 'expense') return 'Other Expense';
  return 'Uncategorized';
}

export function normalizeDescriptionText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, 250);
}

export function normalizeReferenceText(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value.trim().replace(/\s+/g, ' ').slice(0, 100);
  return cleaned.length > 0 ? cleaned : null;
}

function parseTypeToken(raw: string): TransactionType | null {
  const token = raw.trim().toLowerCase();
  if (!token) return null;
  if (
    ['income', 'credit', 'cr', 'deposit', 'inflow', 'in', '+'].includes(token) ||
    token.startsWith('cr ')
  ) {
    return 'income';
  }
  if (
    ['expense', 'debit', 'dr', 'withdrawal', 'outflow', 'out', '-'].includes(token) ||
    token.startsWith('dr ')
  ) {
    return 'expense';
  }
  return null;
}

function isEmptyCell(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return trimmed === '' || trimmed === '-' || trimmed === '--';
}

function parseAmountCell(
  raw: string,
  options: { allowNegative?: boolean; allowZero?: boolean } = {},
) {
  let text = raw.trim();
  let trailingMarker: TransactionType | null = null;

  const suffixMatch = /^(.*?)\s*\b(CR|DR)\b\.?$/i.exec(text);
  if (suffixMatch) {
    text = (suffixMatch[1] ?? '').trim();
    trailingMarker = (suffixMatch[2] ?? '').toUpperCase() === 'CR' ? 'income' : 'expense';
  }

  const parsed = parseAmountToMinor(text, {
    allowNegative: options.allowNegative ?? true,
    allowZero: options.allowZero ?? false,
  });

  return { parsed, trailingMarker };
}

/**
 * Normalizes a mapped CSV row into a staged `ImportRowItem` (before duplicate
 * detection). Invalid rows are preserved with descriptive error messages so the
 * user can fix or skip them in the Import Preview UI.
 */
export function normalizeCsvRow(
  rawRow: Record<string, string>,
  rowNumber: number,
  mapping: ImportColumnMapping,
): ImportRowItem {
  const errors: string[] = [];

  const rawDate = String(rawRow[mapping.dateColumn] ?? '').trim();
  const parsedDate = parseStatementDate(rawDate, mapping.dateFormat);
  if (!parsedDate) {
    errors.push(rawDate ? `Invalid date "${rawDate}".` : 'Date is missing.');
  }

  const rawDescription = String(rawRow[mapping.descriptionColumn] ?? '');
  const description = normalizeDescriptionText(rawDescription);
  if (!description) {
    errors.push('Description is missing.');
  }

  const rawType = mapping.typeColumn ? String(rawRow[mapping.typeColumn] ?? '') : '';
  const explicitType = parseTypeToken(rawType);
  if (mapping.typeColumn && rawType.trim() !== '' && !explicitType) {
    errors.push(`Unrecognized transaction type "${rawType.trim()}".`);
  }

  let amountMinor: number | null = null;
  let type: TransactionType | null = explicitType;

  if (mapping.debitColumn && mapping.creditColumn) {
    const debitRaw = String(rawRow[mapping.debitColumn] ?? '');
    const creditRaw = String(rawRow[mapping.creditColumn] ?? '');
    const hasDebit = !isEmptyCell(debitRaw);
    const hasCredit = !isEmptyCell(creditRaw);

    if (hasDebit && hasCredit) {
      // Some exports put 0 or 0.00 in the unused column.
      const debitZeroCheck = parseAmountCell(debitRaw, { allowNegative: false, allowZero: true });
      const creditZeroCheck = parseAmountCell(creditRaw, { allowNegative: false, allowZero: true });
      const debitIsZero = debitZeroCheck.parsed.ok && debitZeroCheck.parsed.value === 0;
      const creditIsZero = creditZeroCheck.parsed.ok && creditZeroCheck.parsed.value === 0;

      if (!debitIsZero && !creditIsZero) {
        errors.push('Row has both non-zero debit and credit values.');
      } else if (!debitIsZero) {
        const parsedDebit = parseAmountCell(debitRaw, { allowNegative: false, allowZero: false });
        if (!parsedDebit.parsed.ok) errors.push(`Debit amount: ${parsedDebit.parsed.error}`);
        else {
          amountMinor = parsedDebit.parsed.value;
          type = type ?? 'expense';
        }
      } else if (!creditIsZero) {
        const parsedCredit = parseAmountCell(creditRaw, { allowNegative: false, allowZero: false });
        if (!parsedCredit.parsed.ok) errors.push(`Credit amount: ${parsedCredit.parsed.error}`);
        else {
          amountMinor = parsedCredit.parsed.value;
          type = type ?? 'income';
        }
      } else {
        errors.push('Amount must be greater than zero.');
      }
    } else if (hasDebit) {
      const parsedDebit = parseAmountCell(debitRaw, { allowNegative: true, allowZero: false });
      if (!parsedDebit.parsed.ok) errors.push(`Debit amount: ${parsedDebit.parsed.error}`);
      else {
        amountMinor = Math.abs(parsedDebit.parsed.value);
        type = type ?? 'expense';
      }
    } else if (hasCredit) {
      const parsedCredit = parseAmountCell(creditRaw, { allowNegative: false, allowZero: false });
      if (!parsedCredit.parsed.ok) errors.push(`Credit amount: ${parsedCredit.parsed.error}`);
      else {
        amountMinor = parsedCredit.parsed.value;
        type = type ?? 'income';
      }
    } else {
      errors.push('Both debit and credit amounts are empty.');
    }
  } else if (mapping.amountColumn) {
    const amountRaw = String(rawRow[mapping.amountColumn] ?? '');
    if (isEmptyCell(amountRaw)) {
      errors.push('Amount is missing.');
    } else {
      const { parsed, trailingMarker } = parseAmountCell(amountRaw, {
        allowNegative: true,
        allowZero: false,
      });
      if (!parsed.ok) {
        errors.push(parsed.error);
      } else {
        const signedValue = parsed.value;
        amountMinor = Math.abs(signedValue);
        if (!type) {
          if (trailingMarker) type = trailingMarker;
          else if (signedValue < 0) type = 'expense';
          else if (amountRaw.trim().startsWith('+')) type = 'income';
          else type = 'expense';
        }
      }
    }
  } else {
    errors.push('No amount or debit/credit column mapped.');
  }

  const rawCategory = mapping.categoryColumn ? String(rawRow[mapping.categoryColumn] ?? '').trim() : '';
  const category =
    rawCategory.length > 0 && rawCategory.length <= 60
      ? rawCategory
      : suggestCategory(description, type);

  const rawRef = mapping.referenceColumn ? String(rawRow[mapping.referenceColumn] ?? '') : null;
  const reference = normalizeReferenceText(rawRef);

  const valid = errors.length === 0 && parsedDate !== null && type !== null && amountMinor !== null;

  return {
    rowId: randomUUID(),
    rowNumber,
    date: parsedDate ?? '',
    type,
    amountMinor,
    category,
    description,
    reference,
    status: valid ? 'ready' : 'invalid',
    selected: valid,
    duplicateOfTransactionId: null,
    duplicateOfRowId: null,
    duplicateReason: null,
    errors,
    fingerprint: null,
  };
}

export interface RawExtractedRow {
  date: string;
  description: string;
  amountMinor: number | null;
  type: TransactionType | null;
  reference: string | null;
  category?: string | null;
  errors?: string[];
}

/** Normalizes a PDF/AI extracted row into a staged `ImportRowItem`. */
export function normalizeExtractedRow(raw: RawExtractedRow, rowNumber: number): ImportRowItem {
  const errors = [...(raw.errors ?? [])];
  const parsedDate = parseStatementDate(raw.date, 'auto');
  if (!parsedDate) {
    errors.push(raw.date ? `Invalid date "${raw.date}".` : 'Date is missing.');
  }

  const description = normalizeDescriptionText(raw.description);
  if (!description) {
    errors.push('Description is missing.');
  }

  if (raw.type !== 'income' && raw.type !== 'expense') {
    errors.push('Transaction type must be income or expense.');
  }

  if (raw.amountMinor === null || !Number.isSafeInteger(raw.amountMinor) || raw.amountMinor <= 0) {
    errors.push('Amount must be a positive integer in paisa.');
  }

  const reference = normalizeReferenceText(raw.reference);
  const categoryCandidate = raw.category?.trim();
  const category =
    categoryCandidate && categoryCandidate.length <= 60
      ? categoryCandidate
      : suggestCategory(description, raw.type);

  const valid =
    errors.length === 0 &&
    parsedDate !== null &&
    (raw.type === 'income' || raw.type === 'expense') &&
    raw.amountMinor !== null;

  return {
    rowId: randomUUID(),
    rowNumber,
    date: parsedDate ?? '',
    type: raw.type,
    amountMinor: raw.amountMinor,
    category,
    description,
    reference,
    status: valid ? 'ready' : 'invalid',
    selected: valid,
    duplicateOfTransactionId: null,
    duplicateOfRowId: null,
    duplicateReason: null,
    errors,
    fingerprint: null,
  };
}
