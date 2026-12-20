import { z } from 'zod';
import { TRANSACTION_TYPES } from '../models/Transaction';
import { isoDateSchema } from './common.validators';
import { objectIdSchema } from './workspace.validators';

const rangeShape = {
  workspaceId: objectIdSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
};

const isValidRange = (value: { from?: string; to?: string }): boolean =>
  value.from === undefined || value.to === undefined || value.from <= value.to;

/** Query for summary, monthly totals, balance, comparison, savings rate, and cash flow. */
export const financeRangeQuerySchema = z
  .object(rangeShape)
  .strict()
  .refine(isValidRange, { message: '`from` must be on or before `to`.', path: ['from'] });

/** Query for the category breakdown (defaults to expense categories). */
export const categoryBreakdownQuerySchema = z
  .object({
    ...rangeShape,
    type: z
      .enum(TRANSACTION_TYPES, { error: 'Type must be either "income" or "expense".' })
      .default('expense'),
  })
  .strict()
  .refine(isValidRange, { message: '`from` must be on or before `to`.', path: ['from'] });

export type FinanceRangeQuery = z.infer<typeof financeRangeQuerySchema>;
export type CategoryBreakdownQuery = z.infer<typeof categoryBreakdownQuerySchema>;
