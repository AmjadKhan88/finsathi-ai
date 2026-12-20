import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { defineModel } from './defineModel';
import { TRANSACTION_TYPES, type TransactionType } from './Transaction';

export const IMPORT_FILE_TYPES = ['csv', 'pdf'] as const;
export type ImportFileType = (typeof IMPORT_FILE_TYPES)[number];

export const IMPORT_STATUSES = [
  'pending',
  'awaiting_mapping',
  'processing',
  'needs_review',
  'confirming',
  'completed',
  'cancelled',
  'failed',
] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

export const IMPORT_ROW_STATUSES = [
  'ready',
  'invalid',
  'duplicate',
  'possible_duplicate',
  'imported',
  'skipped',
] as const;
export type ImportRowStatus = (typeof IMPORT_ROW_STATUSES)[number];

export const IMPORT_DATE_FORMATS = ['auto', 'YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'] as const;
export type ImportDateFormat = (typeof IMPORT_DATE_FORMATS)[number];

export const IMPORT_EXTRACTION_METHODS = [
  'csv_auto',
  'csv_mapped',
  'pdf_deterministic',
  'pdf_gemini_text',
  'pdf_gemini_vision',
] as const;
export type ImportExtractionMethod = (typeof IMPORT_EXTRACTION_METHODS)[number];

export interface ImportColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string | null;
  debitColumn?: string | null;
  creditColumn?: string | null;
  typeColumn?: string | null;
  categoryColumn?: string | null;
  referenceColumn?: string | null;
  dateFormat: ImportDateFormat;
}

export interface ImportRowItem {
  rowId: string;
  rowNumber: number;
  date: string;
  type: TransactionType | null;
  amountMinor: number | null;
  category: string;
  description: string;
  reference: string | null;
  status: ImportRowStatus;
  selected: boolean;
  duplicateOfTransactionId: string | null;
  duplicateOfRowId: string | null;
  duplicateReason: string | null;
  errors: string[];
  fingerprint: string | null;
}

/**
 * Record of one statement upload (CSV or PDF), staged preview rows,
 * column mapping metadata, and the outcome of confirming it.
 *
 * Rows confirmed into the ledger reference this document through
 * `Transaction.importId` + `Transaction.importRowId`.
 */
export interface ImportAttributes {
  userId: Types.ObjectId;
  workspaceId: Types.ObjectId;
  fileName: string;
  storedFileName: string | null;
  fileType: ImportFileType;
  status: ImportStatus;
  extractionMethod: ImportExtractionMethod | null;
  headers: string[];
  sampleRows: Record<string, string>[];
  rawRows: Record<string, string>[];
  columnMapping: ImportColumnMapping | null;
  rows: ImportRowItem[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedRows: number;
  skippedRows: number;
  errorMessage: string | null;
  confirmedAt: Date | null;
  createdAt: Date;
}

export type ImportDocument = HydratedDocument<ImportAttributes>;

const nonNegativeInteger = {
  validator: (value: number) => Number.isSafeInteger(value) && value >= 0,
  message: 'Row counts must be non-negative integers.',
};

const importColumnMappingSchema = new Schema<ImportColumnMapping>(
  {
    dateColumn: { type: String, required: true, trim: true, maxlength: 120 },
    descriptionColumn: { type: String, required: true, trim: true, maxlength: 120 },
    amountColumn: { type: String, trim: true, maxlength: 120, default: null },
    debitColumn: { type: String, trim: true, maxlength: 120, default: null },
    creditColumn: { type: String, trim: true, maxlength: 120, default: null },
    typeColumn: { type: String, trim: true, maxlength: 120, default: null },
    categoryColumn: { type: String, trim: true, maxlength: 120, default: null },
    referenceColumn: { type: String, trim: true, maxlength: 120, default: null },
    dateFormat: {
      type: String,
      enum: [...IMPORT_DATE_FORMATS],
      default: 'auto',
    },
  },
  { _id: false },
);

const importRowSchema = new Schema<ImportRowItem>(
  {
    rowId: { type: String, required: true, trim: true, maxlength: 64 },
    rowNumber: { type: Number, required: true, min: 1 },
    date: { type: String, trim: true, default: '', maxlength: 20 },
    type: {
      type: String,
      enum: [...TRANSACTION_TYPES, null],
      default: null,
    },
    amountMinor: { type: Number, default: null },
    category: { type: String, trim: true, default: 'Uncategorized', maxlength: 60 },
    description: { type: String, trim: true, default: '', maxlength: 250 },
    reference: { type: String, trim: true, default: null, maxlength: 100 },
    status: {
      type: String,
      enum: [...IMPORT_ROW_STATUSES],
      required: true,
      default: 'invalid',
    },
    selected: { type: Boolean, required: true, default: false },
    duplicateOfTransactionId: { type: String, default: null, maxlength: 64 },
    duplicateOfRowId: { type: String, default: null, maxlength: 64 },
    duplicateReason: { type: String, default: null, maxlength: 250 },
    errors: { type: [String], default: [] },
    fingerprint: { type: String, default: null, maxlength: 64 },
  },
  { _id: false },
);

const importSchema = new Schema<ImportAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Import owner is required.'],
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace is required.'],
    },
    fileName: {
      type: String,
      required: [true, 'File name is required.'],
      trim: true,
      maxlength: [255, 'File name must be at most 255 characters.'],
    },
    storedFileName: {
      type: String,
      trim: true,
      maxlength: [120, 'Stored file name must be at most 120 characters.'],
      default: null,
    },
    fileType: {
      type: String,
      enum: [...IMPORT_FILE_TYPES],
      required: [true, 'File type is required.'],
    },
    status: {
      type: String,
      enum: [...IMPORT_STATUSES],
      required: true,
      default: 'pending',
    },
    extractionMethod: {
      type: String,
      enum: [...IMPORT_EXTRACTION_METHODS, null],
      default: null,
    },
    headers: {
      type: [String],
      default: [],
    },
    sampleRows: {
      type: Schema.Types.Mixed,
      default: [],
    },
    rawRows: {
      type: Schema.Types.Mixed,
      default: [],
      select: false,
    },
    columnMapping: {
      type: importColumnMappingSchema,
      default: null,
    },
    rows: {
      type: [importRowSchema],
      default: [],
    },
    totalRows: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Total rows cannot be negative.'],
      validate: nonNegativeInteger,
    },
    validRows: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Valid rows cannot be negative.'],
      validate: nonNegativeInteger,
    },
    invalidRows: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Invalid rows cannot be negative.'],
      validate: nonNegativeInteger,
    },
    duplicateRows: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Duplicate rows cannot be negative.'],
      validate: nonNegativeInteger,
    },
    importedRows: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Imported rows cannot be negative.'],
      validate: nonNegativeInteger,
    },
    skippedRows: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Skipped rows cannot be negative.'],
      validate: nonNegativeInteger,
    },
    errorMessage: {
      type: String,
      trim: true,
      maxlength: [500, 'Error message must be at most 500 characters.'],
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete (ret as { _id?: unknown })._id;
        delete (ret as { rawRows?: unknown }).rawRows;
        return ret;
      },
    },
  },
);

// Import history for a workspace and for a user, newest first.
importSchema.index({ workspaceId: 1, createdAt: -1 });
importSchema.index({ userId: 1, createdAt: -1 });

export const Import = defineModel<ImportAttributes>('Import', importSchema);
