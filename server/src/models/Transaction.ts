import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { isIsoDate } from '../utils/dates';
import { MAX_AMOUNT_MINOR, formatMinorPlain } from '../utils/money';
import { defineModel } from './defineModel';

export const TRANSACTION_TYPES = ['income', 'expense'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_SOURCES = ['manual', 'csv', 'pdf'] as const;
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

/**
 * A single income or expense line inside a workspace.
 *
 * Money is stored as an integer count of paisa (`amountMinor`) — never as a
 * floating-point number — per the project's money rules. The `amount` virtual
 * exposes the exact decimal string (for example "1250.50") in serialized output.
 * `date` is a calendar date string (`YYYY-MM-DD`) with no timezone component.
 */
export interface TransactionAttributes {
  userId: Types.ObjectId;
  workspaceId: Types.ObjectId;
  type: TransactionType;
  amountMinor: number;
  category: string;
  description: string;
  date: string;
  source: TransactionSource;
  importId: Types.ObjectId | null;
  invoiceId?: Types.ObjectId | null;
  importRowId?: string | null;
  reference?: string | null;
  fingerprint?: string | null;
  createdAt: Date;
}

export type TransactionDocument = HydratedDocument<TransactionAttributes>;

const transactionSchema = new Schema<TransactionAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Transaction owner is required.'],
    },
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace is required.'],
    },
    type: {
      type: String,
      enum: [...TRANSACTION_TYPES],
      required: [true, 'Transaction type is required.'],
    },
    amountMinor: {
      type: Number,
      required: [true, 'Amount is required.'],
      min: [1, 'Amount must be greater than zero.'],
      max: [MAX_AMOUNT_MINOR, 'Amount exceeds the maximum allowed value.'],
      validate: {
        validator: (value: number) => Number.isSafeInteger(value),
        message: 'Amount must be an integer number of paisa.',
      },
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      trim: true,
      minlength: [1, 'Category is required.'],
      maxlength: [60, 'Category must be at most 60 characters.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [250, 'Description must be at most 250 characters.'],
    },
    date: {
      type: String,
      required: [true, 'Date is required.'],
      validate: {
        validator: (value: string) => isIsoDate(value),
        message: 'Date must be a valid calendar date in YYYY-MM-DD format.',
      },
    },
    source: {
      type: String,
      enum: [...TRANSACTION_SOURCES],
      required: true,
      default: 'manual',
    },
    importId: {
      type: Schema.Types.ObjectId,
      ref: 'Import',
      default: null,
    },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', default: null },
    importRowId: {
      type: String,
      trim: true,
      maxlength: [64, 'Import row id must be at most 64 characters.'],
      default: null,
    },
    reference: {
      type: String,
      trim: true,
      maxlength: [100, 'Reference must be at most 100 characters.'],
      default: null,
    },
    fingerprint: {
      type: String,
      trim: true,
      maxlength: [64, 'Fingerprint must be at most 64 characters.'],
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete (ret as { _id?: unknown })._id;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

// Exact decimal PKR string, e.g. "1250.50" (derived from amountMinor).
transactionSchema.virtual('amount').get(function amountVirtual(this: TransactionAttributes): string {
  return formatMinorPlain(this.amountMinor);
});

// History within a workspace, newest first.
transactionSchema.index({ workspaceId: 1, date: -1, createdAt: -1 });
// Ownership-scoped listings and category/date filters.
transactionSchema.index({ userId: 1, workspaceId: 1 });
transactionSchema.index({ workspaceId: 1, category: 1, date: -1 });
// Traceability of imported rows and idempotent import confirmation.
transactionSchema.index({ workspaceId: 1, importId: 1 });
transactionSchema.index(
  { workspaceId: 1, importId: 1, importRowId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      importId: { $type: 'objectId' },
      importRowId: { $type: 'string' },
    },
  },
);
transactionSchema.index({ workspaceId: 1, fingerprint: 1 }, { sparse: true });
transactionSchema.index({ workspaceId: 1, reference: 1 }, { sparse: true });

export const Transaction = defineModel<TransactionAttributes>('Transaction', transactionSchema);
