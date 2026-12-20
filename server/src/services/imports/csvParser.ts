import Papa from 'papaparse';
import { AppError } from '../../utils/AppError';

export const MAX_IMPORT_ROWS = 2000;
const MAX_SAMPLE_ROWS = 10;

export interface ParsedCsvData {
  headers: string[];
  rows: Record<string, string>[];
  sampleRows: Record<string, string>[];
}

function isValidUtf8Buffer(buffer: Buffer): boolean {
  if (buffer.includes(0)) return false; // Reject NUL bytes / binary files disguised as CSV
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    decoder.decode(buffer);
    return true;
  } catch {
    return false;
  }
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Parses an uploaded CSV buffer with Papa Parse.
 *
 * Rejects binary/non-UTF-8 content, empty documents, missing headers,
 * unparseable malformed CSVs, and oversized files above `MAX_IMPORT_ROWS`.
 */
export function parseCsvBuffer(buffer: Buffer): ParsedCsvData {
  if (buffer.length === 0) {
    throw AppError.badRequest('The uploaded CSV file is empty.');
  }

  if (!isValidUtf8Buffer(buffer)) {
    throw AppError.badRequest('CSV file must be valid UTF-8 text without binary data.');
  }

  const text = stripBom(buffer.toString('utf8')).trim();
  if (!text) {
    throw AppError.badRequest('The uploaded CSV file contains no rows.');
  }

  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });

  const headers = (parsed.meta.fields ?? [])
    .map((header) => header.trim())
    .filter((header) => header.length > 0);

  if (headers.length < 2) {
    throw AppError.badRequest(
      'Could not detect valid CSV column headers. Include a header row with at least date, description, and amount/debit/credit columns.',
    );
  }

  if (parsed.meta.renamedHeaders && Object.keys(parsed.meta.renamedHeaders).length > 0) {
    throw AppError.badRequest('CSV column headers must be unique. Rename repeated headers and upload again.');
  }

  // A field-count mismatch can shift or omit financial values. Do not stage
  // structurally malformed rows as if their columns were correctly aligned.
  if (parsed.errors.length > 0) {
    const error = parsed.errors[0]!;
    const location = error.row === undefined ? '' : ` at data row ${error.row + 1}`;
    throw AppError.badRequest(
      `Malformed CSV${location}: ${error.message} Please correct the file and upload again.`,
    );
  }

  const normalizedRows: Record<string, string>[] = [];
  for (const raw of parsed.data) {
    if (!raw || typeof raw !== 'object') continue;
    const record: Record<string, string> = {};
    let hasValue = false;
    for (const header of headers) {
      const value = raw[header];
      const textValue = value === undefined || value === null ? '' : String(value).trim();
      record[header] = textValue;
      if (textValue !== '') hasValue = true;
    }
    if (hasValue) {
      normalizedRows.push(record);
    }
  }

  if (normalizedRows.length === 0) {
    throw new AppError(
      422,
      'IMPORT_NO_TRANSACTIONS',
      'The CSV file has headers but no transaction rows.',
    );
  }

  if (normalizedRows.length > MAX_IMPORT_ROWS) {
    throw AppError.badRequest(
      `CSV contains ${normalizedRows.length} rows, which exceeds the limit of ${MAX_IMPORT_ROWS} rows per import.`,
    );
  }

  return {
    headers,
    rows: normalizedRows,
    sampleRows: normalizedRows.slice(0, MAX_SAMPLE_ROWS),
  };
}
