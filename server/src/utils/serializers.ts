import type { Types } from 'mongoose';
import type {
  ImportColumnMapping,
  ImportExtractionMethod,
  ImportFileType,
  ImportRowItem,
  ImportRowStatus,
  ImportStatus,
} from '../models/Import';
import type { TransactionSource, TransactionType } from '../models/Transaction';
import type { WorkspaceCurrency, WorkspaceType } from '../models/Workspace';
import { formatMinorPlain } from './money';

/**
 * Public API representations. Serializers whitelist fields explicitly so
 * sensitive data (password hashes, token hashes, internal fields) can never
 * leak into a response even if a model gains new fields later.
 */

export interface SerializedUser {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SerializedWorkspace {
  id: string;
  name: string;
  type: WorkspaceType;
  currency: WorkspaceCurrency;
  createdAt: Date;
  updatedAt: Date;
}

export interface SerializedTransaction {
  id: string;
  workspaceId: string;
  type: TransactionType;
  amountMinor: number;
  /** Exact decimal PKR string, e.g. "1250.50" (derived from amountMinor). */
  amount: string;
  category: string;
  description: string;
  date: string;
  source: TransactionSource;
  importId: string | null;
  reference: string | null;
  createdAt: Date;
}

interface UserLike {
  _id: Types.ObjectId | string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

interface WorkspaceLike {
  _id: Types.ObjectId | string;
  name: string;
  type: WorkspaceType;
  currency: WorkspaceCurrency;
  createdAt: Date;
  updatedAt: Date;
}

interface TransactionLike {
  _id: Types.ObjectId | string;
  workspaceId: Types.ObjectId | string;
  type: TransactionType;
  amountMinor: number;
  category: string;
  description: string;
  date: string;
  source: TransactionSource;
  importId?: Types.ObjectId | string | null;
  reference?: string | null;
  createdAt: Date;
}

export function serializeUser(user: UserLike): SerializedUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function serializeWorkspace(workspace: WorkspaceLike): SerializedWorkspace {
  return {
    id: String(workspace._id),
    name: workspace.name,
    type: workspace.type,
    currency: workspace.currency,
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  };
}

export function serializeTransaction(transaction: TransactionLike): SerializedTransaction {
  return {
    id: String(transaction._id),
    workspaceId: String(transaction.workspaceId),
    type: transaction.type,
    amountMinor: transaction.amountMinor,
    amount: formatMinorPlain(transaction.amountMinor),
    category: transaction.category,
    description: transaction.description,
    date: transaction.date,
    source: transaction.source,
    importId: transaction.importId ? String(transaction.importId) : null,
    reference: transaction.reference ?? null,
    createdAt: transaction.createdAt,
  };
}

export interface SerializedImportRow {
  rowId: string;
  rowNumber: number;
  date: string;
  type: TransactionType | null;
  amountMinor: number | null;
  amount: string | null;
  category: string;
  description: string;
  reference: string | null;
  status: ImportRowStatus;
  selected: boolean;
  duplicateOfTransactionId: string | null;
  duplicateOfRowId: string | null;
  duplicateReason: string | null;
  errors: string[];
}

export interface SerializedImportSummary {
  id: string;
  workspaceId: string;
  fileName: string;
  fileType: ImportFileType;
  status: ImportStatus;
  extractionMethod: ImportExtractionMethod | null;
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

export interface SerializedImportDetail extends SerializedImportSummary {
  headers: string[];
  sampleRows: Record<string, string>[];
  columnMapping: ImportColumnMapping | null;
  rows: SerializedImportRow[];
}

interface ImportLike {
  _id: Types.ObjectId | string;
  workspaceId: Types.ObjectId | string;
  fileName: string;
  fileType: ImportFileType;
  status: ImportStatus;
  extractionMethod?: ImportExtractionMethod | null;
  headers?: string[];
  sampleRows?: Record<string, string>[];
  columnMapping?: ImportColumnMapping | null;
  rows?: ImportRowItem[];
  totalRows: number;
  validRows?: number;
  invalidRows?: number;
  duplicateRows?: number;
  importedRows: number;
  skippedRows?: number;
  errorMessage?: string | null;
  confirmedAt?: Date | null;
  createdAt: Date;
}

export function serializeImportRow(row: ImportRowItem): SerializedImportRow {
  return {
    rowId: row.rowId,
    rowNumber: row.rowNumber,
    date: row.date,
    type: row.type ?? null,
    amountMinor: row.amountMinor ?? null,
    amount:
      typeof row.amountMinor === 'number' && Number.isSafeInteger(row.amountMinor)
        ? formatMinorPlain(row.amountMinor)
        : null,
    category: row.category,
    description: row.description,
    reference: row.reference ?? null,
    status: row.status,
    selected: row.selected,
    duplicateOfTransactionId: row.duplicateOfTransactionId ?? null,
    duplicateOfRowId: row.duplicateOfRowId ?? null,
    duplicateReason: row.duplicateReason ?? null,
    errors: [...(row.errors ?? [])],
  };
}

export function serializeImportSummary(record: ImportLike): SerializedImportSummary {
  return {
    id: String(record._id),
    workspaceId: String(record.workspaceId),
    fileName: record.fileName,
    fileType: record.fileType,
    status: record.status,
    extractionMethod: record.extractionMethod ?? null,
    totalRows: record.totalRows,
    validRows: record.validRows ?? 0,
    invalidRows: record.invalidRows ?? 0,
    duplicateRows: record.duplicateRows ?? 0,
    importedRows: record.importedRows,
    skippedRows: record.skippedRows ?? 0,
    errorMessage: record.errorMessage ?? null,
    confirmedAt: record.confirmedAt ?? null,
    createdAt: record.createdAt,
  };
}

export function serializeImportDetail(record: ImportLike): SerializedImportDetail {
  return {
    ...serializeImportSummary(record),
    headers: [...(record.headers ?? [])],
    sampleRows: [...(record.sampleRows ?? [])],
    columnMapping: record.columnMapping ?? null,
    rows: (record.rows ?? []).map((row) => serializeImportRow(row)),
  };
}
