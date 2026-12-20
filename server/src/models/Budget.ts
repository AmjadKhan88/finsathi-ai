import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { isMonthKey } from '../utils/dates';
import { MAX_AMOUNT_MINOR, formatMinorPlain } from '../utils/money';
import { defineModel } from './defineModel';

/**
 * A monthly spending cap for one category within a workspace.
 *
 * `monthlyLimitMinor` is an integer count of paisa (never a float); the
 * `monthlyLimit` virtual exposes the exact decimal string (for example
 * "25000.00"). `month` is a `YYYY-MM` key. A workspace has at most one budget
 * per category per month, enforced by a unique compound index.
 */
export interface BudgetAttributes {
  workspaceId: Types.ObjectId;
  category: string;
  monthlyLimitMinor: number;
  month: string;
  createdAt: Date;
}

export type BudgetDocument = HydratedDocument<BudgetAttributes>;

const budgetSchema = new Schema<BudgetAttributes>(
  {
    workspaceId: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace is required.'],
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      trim: true,
      minlength: [1, 'Category is required.'],
      maxlength: [60, 'Category must be at most 60 characters.'],
    },
    monthlyLimitMinor: {
      type: Number,
      required: [true, 'Monthly limit is required.'],
      min: [1, 'Monthly limit must be greater than zero.'],
      max: [MAX_AMOUNT_MINOR, 'Monthly limit exceeds the maximum allowed value.'],
      validate: {
        validator: (value: number) => Number.isSafeInteger(value),
        message: 'Monthly limit must be an integer number of paisa.',
      },
    },
    month: {
      type: String,
      required: [true, 'Month is required.'],
      validate: {
        validator: (value: string) => isMonthKey(value),
        message: 'Month must be in YYYY-MM format.',
      },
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

// Exact decimal PKR string, e.g. "25000.00" (derived from monthlyLimitMinor).
budgetSchema.virtual('monthlyLimit').get(function monthlyLimitVirtual(
  this: BudgetAttributes,
): string {
  return formatMinorPlain(this.monthlyLimitMinor);
});

// One budget line per workspace + month + category.
budgetSchema.index({ workspaceId: 1, month: 1, category: 1 }, { unique: true });

export const Budget = defineModel<BudgetAttributes>('Budget', budgetSchema);
