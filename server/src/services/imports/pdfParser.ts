import { extractText, extractTextItems, getDocumentProxy } from 'unpdf';
import { AppError } from '../../utils/AppError';
import { parseAmountToMinor } from '../../utils/money';
import { parseStatementDate, type RawExtractedRow } from './normalize';

export const MAX_PDF_PAGES = 30;
const MIN_TEXT_CHARS_FOR_DIGITAL_PDF = 50;

export interface ExtractedPdfContent {
  totalPages: number;
  pagesText: string[];
  mergedText: string;
  isScanned: boolean;
}

export function hasPdfMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
}

/**
 * Reconstructs readable horizontal lines from PDF text items sorted top-to-bottom,
 * left-to-right so tabular bank statements stay intact across columns.
 */
function reconstructLinesFromItems(items: readonly PositionedItem[]): string[] {
  if (items.length === 0) return [];

  const sorted = [...items]
    .filter((item) => item.str.trim().length > 0)
    .sort((a, b) => {
      if (Math.abs(b.y - a.y) > 2.5) return b.y - a.y;
      return a.x - b.x;
    });

  const rows: PositionedItem[][] = [];
  for (const item of sorted) {
    const currentRow = rows[rows.length - 1];
    const anchor = currentRow?.[0];
    if (currentRow && anchor && Math.abs(anchor.y - item.y) <= 2.5) {
      currentRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((item) => item.str.trim())
      .join('  '),
  );
}

/**
 * Extracts text from a PDF buffer using `unpdf`, rejecting corrupt PDFs,
 * empty files, and documents exceeding `MAX_PDF_PAGES`.
 */
export async function extractPdfContent(buffer: Buffer): Promise<ExtractedPdfContent> {
  if (buffer.length === 0) {
    throw AppError.badRequest('The uploaded PDF file is empty.');
  }

  if (!hasPdfMagicBytes(buffer)) {
    throw AppError.badRequest('Invalid PDF file. Expected a valid %PDF- document.');
  }

  let totalPages: number;
  let pagesText: string[];

  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    totalPages = pdf.numPages;

    if (totalPages <= 0) {
      throw AppError.badRequest('The uploaded PDF contains no pages.');
    }

    if (totalPages > MAX_PDF_PAGES) {
      throw AppError.badRequest(
        `PDF has ${totalPages} pages, which exceeds the limit of ${MAX_PDF_PAGES} pages per import.`,
      );
    }

    const itemResult = await extractTextItems(pdf);
    const reconstructedPages = itemResult.items.map((pageItems) =>
      reconstructLinesFromItems(pageItems).join('\n'),
    );

    const hasReconstructed = reconstructedPages.some((page) => page.trim().length > 0);
    if (hasReconstructed) {
      pagesText = reconstructedPages;
    } else {
      const plain = await extractText(pdf, { mergePages: false });
      pagesText = plain.text;
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.badRequest(
      'Could not read the PDF document. The file may be corrupted, encrypted, or malformed.',
    );
  }

  const mergedText = pagesText.join('\n').trim();
  const alnumCount = (mergedText.match(/[A-Za-z0-9]/g) ?? []).length;

  return {
    totalPages,
    pagesText,
    mergedText,
    isScanned: alnumCount < MIN_TEXT_CHARS_FOR_DIGITAL_PDF,
  };
}

const DATE_PREFIX_PATTERN =
  /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[\s/-][A-Za-z]{3,9}[\s,/-]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4})\b/;

const REFERENCE_TOKEN_PATTERN = /\b(?:REF|TXN|CHQ|UTR|ID)[#:\s-]*([A-Za-z0-9-]{4,32})\b/i;

const HEADER_LINE_KEYWORDS = [
  'opening balance',
  'closing balance',
  'available balance',
  'brought forward',
  'carried forward',
  'balance b/f',
  'balance c/f',
  'total debit',
  'total credit',
  'statement period',
  'date  description',
  'date description',
];

const AMOUNT_TOKEN_PATTERN =
  /(?:PKR|Rs\.?)?\s*(?:\(\s*\d+(?:,\d{3})*(?:\.\d{1,2})?\s*\)|[+-]?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|[+-]?\d+(?:\.\d{1,2})?)(?:\s*(?:CR|DR))?/gi;

interface ColumnHeaderHints {
  hasTransactionHeader: boolean;
  hasDebitCreditColumns: boolean;
  hasBalanceColumn: boolean;
}

function detectHeaderHints(lines: readonly string[]): ColumnHeaderHints {
  for (const line of lines.slice(0, 30)) {
    const lower = line.toLowerCase();
    const hasDate = /\bdate\b/.test(lower);
    const hasDescription = /\b(description|details|narration|particulars|memo|narrative)\b/.test(lower);
    const hasDebitCredit =
      (lower.includes('debit') || lower.includes('withdrawal') || /\bdr\b/.test(lower)) &&
      (lower.includes('credit') || lower.includes('deposit') || /\bcr\b/.test(lower));
    if (hasDate && hasDescription && (hasDebitCredit || /\bamount\b/.test(lower))) {
      return {
        hasTransactionHeader: true,
        hasDebitCreditColumns: hasDebitCredit,
        hasBalanceColumn: lower.includes('balance'),
      };
    }
  }
  return { hasTransactionHeader: false, hasDebitCreditColumns: false, hasBalanceColumn: false };
}

function extractAmountTokens(text: string): Array<{
  raw: string;
  amountMinor: number;
  signed: number;
  marker: 'income' | 'expense' | null;
  index: number;
}> {
  const results: Array<{
    raw: string;
    amountMinor: number;
    signed: number;
    marker: 'income' | 'expense' | null;
    index: number;
  }> = [];

  for (const match of text.matchAll(AMOUNT_TOKEN_PATTERN)) {
    const raw = match[0];
    const index = match.index ?? 0;

    const trimmed = raw.trim();
    const hasFormatting =
      /[.,]|PKR|Rs|CR|DR|[+-]|\(/i.test(trimmed);
    // Text extraction preserves column gaps as two spaces. An integer in its
    // own column can be an amount even without a decimal or currency marker.
    const tokenStart = index + raw.indexOf(trimmed);
    const isolatedColumn = /\s{2,}$/.test(text.slice(0, tokenStart)) &&
      /^(?:\s{2,}|\s*$)/.test(text.slice(index + raw.length));
    if (!hasFormatting && !isolatedColumn) continue;

    let marker: 'income' | 'expense' | null = null;
    let numericText = trimmed;
    const markerMatch = /^(.*?)\s*\b(CR|DR)\b$/i.exec(numericText);
    if (markerMatch) {
      numericText = (markerMatch[1] ?? '').trim();
      marker = (markerMatch[2] ?? '').toUpperCase() === 'CR' ? 'income' : 'expense';
    }

    const parsed = parseAmountToMinor(numericText, { allowNegative: true, allowZero: true });
    if (!parsed.ok) continue;

    results.push({
      raw: trimmed,
      amountMinor: Math.abs(parsed.value),
      signed: parsed.value,
      marker,
      index,
    });
  }

  return results;
}

/**
 * Deterministic bank-statement parser for clean text-based PDFs.
 *
 * Extracts dated rows with descriptions, amounts (including Debit/Credit/Balance
 * columns or CR/DR markers), and optional reference numbers. Returns an empty
 * array when the text does not match structured tabular lines, allowing the
 * Gemini fallback to run when configured.
 */
export function parsePdfStatementDeterministic(pagesText: readonly string[]): RawExtractedRow[] {
  const lines = pagesText
    .flatMap((page) => page.split(/\r?\n/))
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return [];

  const hints = detectHeaderHints(lines);
  // Dated amounts also appear on invoices and other documents. Without a
  // transaction table header, leave interpretation to the fallback.
  if (!hints.hasTransactionHeader) return [];
  const extracted: RawExtractedRow[] = [];

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (HEADER_LINE_KEYWORDS.some((kw) => lower.includes(kw))) continue;

    const dateMatch = DATE_PREFIX_PATTERN.exec(line);
    if (!dateMatch) continue;

    const rawDate = dateMatch[1] ?? '';
    const parsedDate = parseStatementDate(rawDate, 'auto');
    if (!parsedDate) continue;

    const rest = line.slice(dateMatch[0].length).trim();
    if (!rest) continue;

    const tokens = extractAmountTokens(rest);
    if (tokens.length === 0) continue;

    // Identify transaction amount token(s): if a Balance column is present and >=2 tokens exist,
    // the last token is typically the running balance.
    let amountTokens = tokens;
    if ((hints.hasBalanceColumn || tokens.length >= 3) && tokens.length >= 2) {
      amountTokens = tokens.slice(0, -1);
    }

    const firstAmountIndex = amountTokens[0]?.index ?? rest.length;
    let descriptionPart = rest.slice(0, firstAmountIndex).trim();

    let reference: string | null = null;
    const refMatch = REFERENCE_TOKEN_PATTERN.exec(rest);
    if (refMatch?.[1]) {
      reference = refMatch[1].trim();
      descriptionPart = descriptionPart.replace(refMatch[0], '').trim();
    }

    // Also inspect explicit CR / DR / Debit / Credit keywords in the line.
    const nonZeroTokens = amountTokens.filter((token) => token.amountMinor > 0);
    if (nonZeroTokens.length === 0) continue;

    let chosen = nonZeroTokens[0]!;
    let type: 'income' | 'expense' | null = chosen.marker;

    if (hints.hasDebitCreditColumns && amountTokens.length === 2) {
      const debitToken = amountTokens[0]!;
      const creditToken = amountTokens[1]!;
      if (debitToken.amountMinor > 0 && creditToken.amountMinor === 0) {
        chosen = debitToken;
        type = 'expense';
      } else if (creditToken.amountMinor > 0 && debitToken.amountMinor === 0) {
        chosen = creditToken;
        type = 'income';
      }
    }

    if (!type) {
      if (chosen.signed < 0) type = 'expense';
      else if (chosen.raw.startsWith('+')) type = 'income';
      else if (/\b(credit|deposit|salary|refund|received|cr)\b/i.test(descriptionPart)) {
        type = 'income';
      } else {
        type = 'expense';
      }
    }

    const description = descriptionPart.replace(/\s{2,}/g, ' ').replace(/[-|]+$/, '').trim();
    if (!description || !/[A-Za-z]/.test(description)) continue;

    extracted.push({
      date: parsedDate,
      description,
      amountMinor: chosen.amountMinor,
      type,
      reference,
    });
  }

  return extracted;
}
