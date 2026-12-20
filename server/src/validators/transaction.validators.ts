import { z } from 'zod';
import { TRANSACTION_TYPES } from '../models/Transaction';
import { parseAmountToMinor } from '../utils/money';
import { isoDateSchema } from './common.validators';
import { objectIdSchema } from './workspace.validators';

export const transactionIdParamsSchema = z.object({ id: objectIdSchema });

/**
 * Monetary input for write requests: accepts a decimal string such as
 * "1250.50" (preferred) or a JSON number, and converts it to integer paisa
 * using digit manipulation only. Negative, zero, over-precise, malformed, and
 * out-of-range amounts are rejected.
 */
export const amountInputSchema = z
  .union([z.string(), z.number()], {
    error: 'Amount must be a decimal number such as "1250.50".',
  })
  .transform((value, ctx) => {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      ctx.addIssue({ code: 'custom', message: 'Amount must be a finite number.' });
      return z.NEVER;
    }

    const parsed = parseAmountToMinor(typeof value === 'number' ? String(value) : value, {
      allowNegative: false,
      allowZero: false,
    });

    if (!parsed.ok) {
      ctx.addIssue({ code: 'custom', message: parsed.error });
      return z.NEVER;
    }

    return parsed.value;
  });

export const transactionTypeSchema = z.enum(TRANSACTION_TYPES, {
  error: 'Type must be either "income" or "expense".',
});

export const categorySchema = z
  .string()
  .trim()
  .min(1, 'Category is required.')
  .max(60, 'Category must be at most 60 characters.');

export const descriptionSchema = z
  .string()
  .trim()
  .max(250, 'Description must be at most 250 characters.');

/**
 * Write schemas accept `amount` as a decimal string (or number) and expose the
 * parsed integer paisa as `amountMinor` to controllers and services.
 */
export const createTransactionSchema = z
  .object({
    // Omit to record the transaction in the caller's default (Personal) workspace.
    workspaceId: objectIdSchema.optional(),
    type: transactionTypeSchema,
    amount: amountInputSchema,
    category: categorySchema,
    description: descriptionSchema.default(''),
    date: isoDateSchema,
  })
  .strict()
  .transform(({ amount, ...rest }) => ({ ...rest, amountMinor: amount }));

export const updateTransactionSchema = z
  .object({
    type: transactionTypeSchema.optional(),
    amount: amountInputSchema.optional(),
    category: categorySchema.optional(),
    description: descriptionSchema.optional(),
    date: isoDateSchema.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to update: type, amount, category, description, or date.',
  })
  .transform(({ amount, ...rest }) => ({
    ...rest,
    ...(amount !== undefined ? { amountMinor: amount } : {}),
  }));

const pageSchema = z.coerce
  .number()
  .int('Page must be a whole number.')
  .min(1, 'Page must be at least 1.')
  .default(1);

const limitSchema = z.coerce
  .number()
  .int('Limit must be a whole number.')
  .min(1, 'Limit must be between 1 and 100.')
  .max(100, 'Limit must be between 1 and 100.')
  .default(20);

export const listTransactionsQuerySchema = z
  .object({
    workspaceId: objectIdSchema.optional(),
    type: transactionTypeSchema.optional(),
    category: z
      .string()
      .trim()
      .min(1, 'Category filter cannot be empty.')
      .max(60, 'Category filter must be at most 60 characters.')
      .optional(),
    search: z
      .string()
      .trim()
      .min(1, 'Search cannot be empty.')
      .max(100, 'Search must be at most 100 characters.')
      .optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    page: pageSchema,
    limit: limitSchema,
  })
  .strict()
  .refine(
    (value) => value.from === undefined || value.to === undefined || value.from <= value.to,
    { message: '`from` must be on or before `to`.', path: ['from'] },
  );

export const transactionCategoriesQuerySchema = z
  .object({
    workspaceId: objectIdSchema.optional(),
  })
  .strict();

export type TransactionIdParams = z.infer<typeof transactionIdParamsSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type TransactionCategoriesQuery = z.infer<typeof transactionCategoriesQuerySchema>;
