import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { logger } from '../../config/logger';
import {
  Import,
  type ImportColumnMapping,
  type ImportDocument,
  type ImportExtractionMethod,
  type ImportRowItem,
} from '../../models/Import';
import { Transaction } from '../../models/Transaction';
import { AppError } from '../../utils/AppError';
import { isIsoDate } from '../../utils/dates';
import {
  serializeImportDetail,
  serializeImportSummary,
  type SerializedImportDetail,
  type SerializedImportSummary,
} from '../../utils/serializers';
import type {
  ColumnMappingInput,
  ConfirmImportBody,
  ListImportsQuery,
  UpdateImportRowInput,
} from '../../validators/import.validators';
import { resolveWorkspaceForUser } from '../workspace.service';
import {
  extractTransactionsWithGeminiText,
  extractTransactionsWithGeminiVision,
  isGeminiExtractionConfigured,
} from './aiExtractor';
import { MAX_IMPORT_ROWS, parseCsvBuffer } from './csvParser';
import { annotateImportDuplicates, computeTransactionFingerprint } from './dedupe';
import {
  detectCsvColumnMapping,
  normalizeCsvRow,
  normalizeExtractedRow,
} from './normalize';
import { extractPdfContent, parsePdfStatementDeterministic } from './pdfParser';

const IMPORT_NOT_FOUND_MESSAGE = 'Import not found.';

export interface ImportListResult {
  items: SerializedImportSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function summarizeRowCounts(rows: readonly ImportRowItem[]): {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
} {
  let invalidRows = 0;
  let duplicateRows = 0;
  for (const row of rows) {
    if (row.status === 'invalid') invalidRows += 1;
    if (row.status === 'duplicate' || row.status === 'possible_duplicate') duplicateRows += 1;
  }
  return {
    totalRows: rows.length,
    validRows: rows.length - invalidRows,
    invalidRows,
    duplicateRows,
  };
}

async function findOwnedImport(
  userId: string,
  importId: string,
  options: { includeRawRows?: boolean } = {},
): Promise<ImportDocument> {
  if (!mongoose.isValidObjectId(importId)) {
    throw AppError.notFound(IMPORT_NOT_FOUND_MESSAGE);
  }

  const query = Import.findOne({ _id: importId, userId });
  if (options.includeRawRows) {
    query.select('+rawRows');
  }

  const record = await query;
  if (!record) {
    throw AppError.notFound(IMPORT_NOT_FOUND_MESSAGE);
  }
  return record;
}

function validateMappingHeaders(headers: readonly string[], mapping: ImportColumnMapping): void {
  const headerSet = new Set(headers);
  const refs: Array<[string, string | null | undefined]> = [
    ['dateColumn', mapping.dateColumn],
    ['descriptionColumn', mapping.descriptionColumn],
    ['amountColumn', mapping.amountColumn],
    ['debitColumn', mapping.debitColumn],
    ['creditColumn', mapping.creditColumn],
    ['typeColumn', mapping.typeColumn],
    ['categoryColumn', mapping.categoryColumn],
    ['referenceColumn', mapping.referenceColumn],
  ];

  for (const [field, col] of refs) {
    if (col && !headerSet.has(col)) {
      throw AppError.badRequest(`Mapped column "${col}" does not exist in CSV headers.`, [
        { path: field, message: `Column "${col}" not found in uploaded CSV.` },
      ]);
    }
  }
}

function toColumnMapping(input: ColumnMappingInput): ImportColumnMapping {
  return {
    dateColumn: input.dateColumn,
    descriptionColumn: input.descriptionColumn,
    amountColumn: input.amountColumn ?? null,
    debitColumn: input.debitColumn ?? null,
    creditColumn: input.creditColumn ?? null,
    typeColumn: input.typeColumn ?? null,
    categoryColumn: input.categoryColumn ?? null,
    referenceColumn: input.referenceColumn ?? null,
    dateFormat: input.dateFormat ?? 'auto',
  };
}

/**
 * Processes an uploaded CSV file, validates headers/rows, detects duplicates,
 * and stages the import in `needs_review` (or `awaiting_mapping` if headers
 * cannot be auto-detected and no manual mapping was provided).
 */
export async function createCsvImport(params: {
  userId: string;
  workspaceId?: string;
  filePath: string;
  fileName: string;
  storedFileName: string;
  mapping?: ColumnMappingInput;
}): Promise<SerializedImportDetail> {
  const workspace = await resolveWorkspaceForUser(params.userId, params.workspaceId);
  const buffer = await fs.readFile(params.filePath);
  const parsedCsv = parseCsvBuffer(buffer);

  const manualMapping = params.mapping ? toColumnMapping(params.mapping) : null;
  if (manualMapping) {
    validateMappingHeaders(parsedCsv.headers, manualMapping);
  }

  const detectedMapping = manualMapping ?? detectCsvColumnMapping(parsedCsv.headers);
  const workspaceIdStr = String(workspace._id);

  if (!detectedMapping) {
    const record = await Import.create({
      userId: new mongoose.Types.ObjectId(params.userId),
      workspaceId: workspace._id,
      fileName: params.fileName,
      storedFileName: params.storedFileName,
      fileType: 'csv',
      status: 'awaiting_mapping',
      extractionMethod: null,
      headers: parsedCsv.headers,
      sampleRows: parsedCsv.sampleRows,
      rawRows: parsedCsv.rows,
      columnMapping: null,
      rows: [],
      totalRows: parsedCsv.rows.length,
      validRows: 0,
      invalidRows: 0,
      duplicateRows: 0,
      importedRows: 0,
      skippedRows: 0,
    });

    logger.info(
      { importId: String(record._id), fileType: 'csv', status: record.status, totalRows: record.totalRows },
      'CSV staged awaiting column mapping',
    );
    return serializeImportDetail(record);
  }

  const normalized = parsedCsv.rows.map((rawRow, index) =>
    normalizeCsvRow(rawRow, index + 1, detectedMapping),
  );
  const annotated = await annotateImportDuplicates(workspaceIdStr, normalized);
  const counts = summarizeRowCounts(annotated);

  const record = await Import.create({
    userId: new mongoose.Types.ObjectId(params.userId),
    workspaceId: workspace._id,
    fileName: params.fileName,
    storedFileName: params.storedFileName,
    fileType: 'csv',
    status: 'needs_review',
    extractionMethod: manualMapping ? 'csv_mapped' : 'csv_auto',
    headers: parsedCsv.headers,
    sampleRows: parsedCsv.sampleRows,
    rawRows: parsedCsv.rows,
    columnMapping: detectedMapping,
    rows: annotated,
    ...counts,
    importedRows: 0,
    skippedRows: 0,
  });

  logger.info(
    { importId: String(record._id), fileType: 'csv', status: record.status, totalRows: record.totalRows },
    'CSV import staged for review',
  );
  return serializeImportDetail(record);
}

/**
 * Processes an uploaded PDF bank statement using deterministic parsing first,
 * falling back to Gemini structured JSON extraction (and optional vision OCR
 * for scanned PDFs when configured). Never writes transactions until confirmed.
 */
export async function createPdfImport(params: {
  userId: string;
  workspaceId?: string;
  filePath: string;
  fileName: string;
  storedFileName: string;
}): Promise<SerializedImportDetail> {
  const workspace = await resolveWorkspaceForUser(params.userId, params.workspaceId);
  const buffer = await fs.readFile(params.filePath);
  const extracted = await extractPdfContent(buffer);

  let rawTransactions: ReturnType<typeof parsePdfStatementDeterministic>;
  let extractionMethod: ImportExtractionMethod = 'pdf_deterministic';

  if (extracted.isScanned) {
    if (!isGeminiExtractionConfigured()) {
      throw new AppError(
        422,
        'SCANNED_PDF_UNSUPPORTED',
        'This PDF appears to be scanned or image-only. Upload a text-based PDF or CSV statement, or configure Gemini AI for OCR extraction.',
      );
    }
    rawTransactions = await extractTransactionsWithGeminiVision(buffer);
    extractionMethod = 'pdf_gemini_vision';
  } else {
    rawTransactions = parsePdfStatementDeterministic(extracted.pagesText);
    if (rawTransactions.length === 0) {
      if (isGeminiExtractionConfigured()) {
        rawTransactions = await extractTransactionsWithGeminiText(extracted.mergedText);
        extractionMethod = 'pdf_gemini_text';
      }
    }
  }

  if (rawTransactions.length === 0) {
    throw new AppError(
      422,
      'IMPORT_NO_TRANSACTIONS',
      'No valid financial transactions were found in this PDF. Verify that it is a bank or wallet statement.',
    );
  }

  if (rawTransactions.length > MAX_IMPORT_ROWS) {
    throw AppError.badRequest(
      `PDF contains ${rawTransactions.length} transactions, which exceeds the limit of ${MAX_IMPORT_ROWS} rows per import.`,
    );
  }

  const normalized = rawTransactions.map((row, index) => normalizeExtractedRow(row, index + 1));
  const annotated = await annotateImportDuplicates(String(workspace._id), normalized);
  const counts = summarizeRowCounts(annotated);

  const record = await Import.create({
    userId: new mongoose.Types.ObjectId(params.userId),
    workspaceId: workspace._id,
    fileName: params.fileName,
    storedFileName: params.storedFileName,
    fileType: 'pdf',
    status: 'needs_review',
    extractionMethod,
    headers: [],
    sampleRows: [],
    rawRows: [],
    columnMapping: null,
    rows: annotated,
    ...counts,
    importedRows: 0,
    skippedRows: 0,
  });

  logger.info(
    {
      importId: String(record._id),
      fileType: 'pdf',
      extractionMethod,
      status: record.status,
      totalRows: record.totalRows,
    },
    'PDF import staged for review',
  );
  return serializeImportDetail(record);
}

/** Lists import history for one workspace owned by the caller, newest first. */
export async function listImports(
  userId: string,
  query: ListImportsQuery,
): Promise<ImportListResult> {
  const workspace = await resolveWorkspaceForUser(userId, query.workspaceId);
  const filter = {
    workspaceId: workspace._id,
    userId: new mongoose.Types.ObjectId(userId),
  };

  const skip = (query.page - 1) * query.limit;
  const [documents, total] = await Promise.all([
    Import.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(query.limit),
    Import.countDocuments(filter),
  ]);

  return {
    items: documents.map((record) => serializeImportSummary(record)),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}

/** Returns full import preview and row details for an owned import. */
export async function getImport(
  userId: string,
  importId: string,
): Promise<SerializedImportDetail> {
  const record = await findOwnedImport(userId, importId);
  return serializeImportDetail(record);
}

/** Applies or updates manual CSV column mapping and re-runs normalization + dedupe. */
export async function applyImportMapping(
  userId: string,
  importId: string,
  mappingInput: ColumnMappingInput,
): Promise<SerializedImportDetail> {
  const record = await findOwnedImport(userId, importId, { includeRawRows: true });

  if (record.fileType !== 'csv') {
    throw new AppError(
      409,
      'IMPORT_INVALID_STATE',
      'Column mapping is only available for CSV imports.',
    );
  }

  if (record.status !== 'awaiting_mapping' && record.status !== 'needs_review') {
    throw new AppError(
      409,
      'IMPORT_INVALID_STATE',
      'Column mapping cannot be changed after an import is confirmed or cancelled.',
    );
  }

  if (!record.rawRows || record.rawRows.length === 0) {
    throw new AppError(
      409,
      'IMPORT_INVALID_STATE',
      'Original CSV rows are no longer available for remapping. Please re-upload the CSV.',
    );
  }

  const mapping = toColumnMapping(mappingInput);
  validateMappingHeaders(record.headers, mapping);

  const normalized = record.rawRows.map((rawRow, index) =>
    normalizeCsvRow(rawRow, index + 1, mapping),
  );
  const annotated = await annotateImportDuplicates(String(record.workspaceId), normalized);
  const counts = summarizeRowCounts(annotated);

  record.columnMapping = mapping;
  record.extractionMethod = 'csv_mapped';
  record.status = 'needs_review';
  record.rows = annotated;
  record.totalRows = counts.totalRows;
  record.validRows = counts.validRows;
  record.invalidRows = counts.invalidRows;
  record.duplicateRows = counts.duplicateRows;

  await record.save();
  return serializeImportDetail(record);
}

/** Edits a single staged row while the import is in `needs_review`. */
export async function updateImportRow(
  userId: string,
  importId: string,
  rowId: string,
  input: UpdateImportRowInput,
): Promise<SerializedImportDetail> {
  const record = await findOwnedImport(userId, importId);

  if (record.status !== 'needs_review') {
    throw new AppError(
      409,
      'IMPORT_INVALID_STATE',
      'Rows can only be edited while the import is awaiting review.',
    );
  }

  const targetIndex = record.rows.findIndex((row) => row.rowId === rowId);
  if (targetIndex === -1) {
    throw AppError.notFound('Import row not found.');
  }

  const current = record.rows[targetIndex]!;
  const dataChanged =
    input.date !== undefined ||
    input.type !== undefined ||
    input.amountMinor !== undefined ||
    input.category !== undefined ||
    input.description !== undefined ||
    input.reference !== undefined;

  const updatedDate = input.date ?? current.date;
  const updatedType = input.type ?? current.type;
  const updatedAmountMinor = input.amountMinor ?? current.amountMinor;
  const updatedCategory = input.category ?? current.category;
  const updatedDescription = input.description ?? current.description;
  const updatedReference = input.reference !== undefined ? input.reference : current.reference;

  const errors: string[] = [];
  if (!updatedDate || !isIsoDate(updatedDate)) {
    errors.push('Date must be a valid YYYY-MM-DD date.');
  }
  if (updatedType !== 'income' && updatedType !== 'expense') {
    errors.push('Transaction type must be income or expense.');
  }
  if (
    updatedAmountMinor === null ||
    !Number.isSafeInteger(updatedAmountMinor) ||
    updatedAmountMinor <= 0
  ) {
    errors.push('Amount must be greater than zero.');
  }
  if (!updatedDescription || updatedDescription.trim().length === 0) {
    errors.push('Description is required.');
  }
  if (!updatedCategory || updatedCategory.trim().length === 0) {
    errors.push('Category is required.');
  }

  const isValid = errors.length === 0;

  if (!isValid && input.selected === true) {
    throw AppError.badRequest('Fix row validation errors before selecting it for import.');
  }

  const updatedRow: ImportRowItem = {
    ...current,
    date: updatedDate,
    type: updatedType,
    amountMinor: updatedAmountMinor,
    category: updatedCategory.trim(),
    description: updatedDescription.trim(),
    reference: updatedReference,
    errors,
    status: dataChanged ? (isValid ? 'ready' : 'invalid') : current.status,
    selected: isValid ? (input.selected ?? current.selected) : false,
    duplicateOfTransactionId: isValid ? current.duplicateOfTransactionId : null,
    duplicateOfRowId: isValid ? current.duplicateOfRowId : null,
    duplicateReason: isValid ? current.duplicateReason : null,
  };

  if (dataChanged) {
    const nextRows = [...record.rows];
    nextRows[targetIndex] = updatedRow;
    const reannotated = await annotateImportDuplicates(String(record.workspaceId), nextRows);

    // Preserve explicit selection override on the edited row when valid, or keep user's
    // existing selection choices on other untouched rows.
    const mergedRows = reannotated.map((row, idx) => {
      if (idx === targetIndex) {
        if (input.selected !== undefined && row.status !== 'invalid') {
          return { ...row, selected: input.selected };
        }
        return row;
      }
      const prev = record.rows[idx];
      if (prev && row.status !== 'invalid') {
        return { ...row, selected: prev.selected };
      }
      return row;
    });

    record.rows = mergedRows;
  } else {
    const nextRows = [...record.rows];
    nextRows[targetIndex] = updatedRow;
    record.rows = nextRows;
  }

  const counts = summarizeRowCounts(record.rows);
  record.totalRows = counts.totalRows;
  record.validRows = counts.validRows;
  record.invalidRows = counts.invalidRows;
  record.duplicateRows = counts.duplicateRows;

  await record.save();
  return serializeImportDetail(record);
}

/**
 * Atomically and idempotently confirms an import, writing only explicitly
 * selected valid rows into `transactions`.
 */
export async function confirmImport(
  userId: string,
  importId: string,
  body: ConfirmImportBody = {},
): Promise<SerializedImportDetail> {
  if (!mongoose.isValidObjectId(importId)) {
    throw AppError.notFound(IMPORT_NOT_FOUND_MESSAGE);
  }

  // Atomic state claim prevents concurrent double-confirmations from duplicating transactions.
  const claimed = await Import.findOneAndUpdate(
    { _id: importId, userId, status: 'needs_review' },
    { $set: { status: 'confirming' } },
    { new: true },
  );

  if (!claimed) {
    const existing = await Import.findOne({ _id: importId, userId });
    if (!existing) {
      throw AppError.notFound(IMPORT_NOT_FOUND_MESSAGE);
    }
    if (existing.status === 'completed') {
      throw new AppError(409, 'IMPORT_ALREADY_CONFIRMED', 'This import has already been confirmed.');
    }
    throw new AppError(
      409,
      'IMPORT_INVALID_STATE',
      `Import cannot be confirmed in its current state (${existing.status}).`,
    );
  }

  const rowIdFilter = body.rowIds ? new Set(body.rowIds) : null;
  const rowsToImport = claimed.rows.filter((row) =>
    rowIdFilter ? rowIdFilter.has(row.rowId) : row.selected,
  );

  const invalidSelected = rowsToImport.filter(
    (row) =>
      row.status === 'invalid' ||
      !isIsoDate(row.date) ||
      (row.type !== 'income' && row.type !== 'expense') ||
      row.amountMinor === null ||
      !Number.isSafeInteger(row.amountMinor) ||
      row.amountMinor <= 0,
  );

  if (invalidSelected.length > 0) {
    await Import.updateOne({ _id: claimed._id }, { $set: { status: 'needs_review' } });
    throw AppError.badRequest(
      'One or more selected rows contain invalid data. Fix or deselect them before confirming.',
    );
  }

  if (rowsToImport.length === 0) {
    await Import.updateOne({ _id: claimed._id }, { $set: { status: 'needs_review' } });
    throw AppError.badRequest('Select at least one valid transaction to import.');
  }

  const workspaceIdStr = String(claimed.workspaceId);
  const docsToInsert = rowsToImport.map((row) => ({
    userId: claimed.userId,
    workspaceId: claimed.workspaceId,
    type: row.type!,
    amountMinor: row.amountMinor!,
    category: row.category || 'Uncategorized',
    description: row.description,
    date: row.date,
    source: claimed.fileType,
    importId: claimed._id,
    importRowId: row.rowId,
    reference: row.reference ?? null,
    fingerprint:
      row.fingerprint ||
      computeTransactionFingerprint({
        workspaceId: workspaceIdStr,
        type: row.type!,
        date: row.date,
        amountMinor: row.amountMinor!,
        description: row.description,
      }),
  }));

  const importedIdSet = new Set(rowsToImport.map((row) => row.rowId));

  try {
    await Transaction.insertMany(docsToInsert, { ordered: true });
  } catch (error) {
    // Clean up any partial inserts and roll the import back to needs_review.
    await Transaction.deleteMany({ workspaceId: claimed.workspaceId, importId: claimed._id });
    await Import.updateOne({ _id: claimed._id }, { $set: { status: 'needs_review' } });
    throw error;
  }

  const updatedRows: ImportRowItem[] = claimed.rows.map((row) => {
    if (importedIdSet.has(row.rowId)) {
      return { ...row, status: 'imported', selected: true };
    }
    return { ...row, status: row.status === 'invalid' ? 'invalid' : 'skipped', selected: false };
  });

  const importedRowsCount = rowsToImport.length;
  const skippedRowsCount = updatedRows.filter((row) => row.status === 'skipped').length;
  const counts = summarizeRowCounts(updatedRows);

  claimed.rows = updatedRows;
  claimed.status = 'completed';
  claimed.importedRows = importedRowsCount;
  claimed.skippedRows = skippedRowsCount;
  claimed.totalRows = counts.totalRows;
  claimed.validRows = counts.validRows;
  claimed.invalidRows = counts.invalidRows;
  // Completed rows become imported/skipped. Retain the preview's duplicate
  // count so the history still reflects what was flagged during review.
  claimed.rawRows = [];
  claimed.confirmedAt = new Date();

  await claimed.save();

  logger.info(
    {
      importId: String(claimed._id),
      fileType: claimed.fileType,
      importedRows: importedRowsCount,
      skippedRows: skippedRowsCount,
      status: claimed.status,
    },
    'Import confirmed',
  );

  return serializeImportDetail(claimed);
}

/** Cancels a staged import so no transactions are created. */
export async function cancelImport(
  userId: string,
  importId: string,
): Promise<SerializedImportDetail> {
  const record = await findOwnedImport(userId, importId);

  if (record.status === 'completed') {
    throw new AppError(
      409,
      'IMPORT_ALREADY_CONFIRMED',
      'Confirmed imports cannot be cancelled.',
    );
  }
  if (record.status === 'cancelled') {
    return serializeImportDetail(record);
  }

  record.status = 'cancelled';
  record.rawRows = [];
  record.rows = record.rows.map((row) => ({
    ...row,
    selected: false,
    status: row.status === 'invalid' ? 'invalid' : 'skipped',
  }));
  record.skippedRows = record.rows.filter((row) => row.status === 'skipped').length;

  await record.save();
  return serializeImportDetail(record);
}
