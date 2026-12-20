import { z } from 'zod';
import { IMPORT_DATE_FORMATS } from '../models/Import';
import { TRANSACTION_TYPES } from '../models/Transaction';
import { parseAmountToMinor } from '../utils/money';
import { isoDateSchema } from './common.validators';
import { objectIdSchema } from './workspace.validators';

export const importIdParamsSchema = z.object({ id: objectIdSchema });

export const importRowParamsSchema = z.object({
  id: objectIdSchema,
  rowId: z.string().trim().min(1, 'Row id is required.').max(64, 'Invalid row id.'),
});

const optionalColumnSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .nullable()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

export const columnMappingBodySchema = z
  .object({
    dateColumn: z.string().trim().min(1, 'Date column is required.').max(120),
    descriptionColumn: z.string().trim().min(1, 'Description column is required.').max(120),
    amountColumn: optionalColumnSchema,
    debitColumn: optionalColumnSchema,
    creditColumn: optionalColumnSchema,
    typeColumn: optionalColumnSchema,
    categoryColumn: optionalColumnSchema,
    referenceColumn: optionalColumnSchema,
    dateFormat: z.enum(IMPORT_DATE_FORMATS).default('auto'),
  })
  .strict()
  .refine(
    (value) => Boolean(value.amountColumn) || (Boolean(value.debitColumn) && Boolean(value.creditColumn)),
    {
      message: 'Map either an Amount column or both Debit and Credit columns.',
      path: ['amountColumn'],
    },
  );

export const uploadImportBodySchema = z
  .object({
    workspaceId: objectIdSchema.optional(),
    mapping: z
      .union([z.string(), columnMappingBodySchema])
      .optional()
      .transform((value, ctx) => {
        if (value === undefined) return undefined;
        if (typeof value !== 'string') return value;
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        try {
          const parsedJson: unknown = JSON.parse(trimmed);
          const validated = columnMappingBodySchema.safeParse(parsedJson);
          if (!validated.success) {
            ctx.addIssue({
              code: 'custom',
              message: validated.error.issues[0]?.message ?? 'Invalid column mapping.',
            });
            return z.NEVER;
          }
          return validated.data;
        } catch {
          ctx.addIssue({ code: 'custom', message: 'Mapping must be valid JSON.' });
          return z.NEVER;
        }
      }),
  })
  .strict();

export const listImportsQuerySchema = z
  .object({
    workspaceId: objectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

const editableAmountSchema = z
  .union([z.string(), z.number()], {
    error: 'Amount must be a decimal number such as "1250.50".',
  })
  .transform((value, ctx) => {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      ctx.addIssue({ code: 'custom', message: 'Amount must be finite.' });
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

export const updateImportRowBodySchema = z
  .object({
    date: isoDateSchema.optional(),
    type: z.enum(TRANSACTION_TYPES).optional(),
    amount: editableAmountSchema.optional(),
    category: z.string().trim().min(1, 'Category is required.').max(60).optional(),
    description: z.string().trim().min(1, 'Description is required.').max(250).optional(),
    reference: z
      .string()
      .trim()
      .max(100)
      .nullable()
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    selected: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to update.',
  })
  .transform(({ amount, ...rest }) => ({
    ...rest,
    ...(amount !== undefined ? { amountMinor: amount } : {}),
  }));

export const confirmImportBodySchema = z
  .object({
    rowIds: z.array(z.string().trim().min(1).max(64)).max(2000).optional(),
  })
  .strict()
  .default({});

export type ImportIdParams = z.infer<typeof importIdParamsSchema>;
export type ImportRowParams = z.infer<typeof importRowParamsSchema>;
export type ColumnMappingInput = z.infer<typeof columnMappingBodySchema>;
export type UploadImportBody = z.infer<typeof uploadImportBodySchema>;
export type ListImportsQuery = z.infer<typeof listImportsQuerySchema>;
export type UpdateImportRowInput = z.infer<typeof updateImportRowBodySchema>;
export type ConfirmImportBody = z.infer<typeof confirmImportBodySchema>;
