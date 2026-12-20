"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, LoaderCircle, Pencil, Plus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/shared/Button";
import { Modal } from "@/components/shared/Modal";
import {
  getApiErrorMessage,
  getApiValidationDetails,
} from "@/lib/api";
import { todayKarachi } from "@/lib/date";
import {
  createTransactionRequest,
  updateTransactionRequest,
} from "@/services/transactions.service";
import type {
  Transaction,
  TransactionCategoryUsage,
  TransactionType,
  Workspace,
} from "@/types";
import { cn } from "@/lib/utils";

/** Option value that reveals the free-text category input. */
const CUSTOM_CATEGORY = "__custom__";

const MAX_AMOUNT_MINOR = 100_000_000_000;
/** Digits with optional thousands separators and up to 2 decimal places (paisa). */
const AMOUNT_FORMAT = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;

/**
 * Validates and parses a PKR input string to integer paisa using digit
 * manipulation only. Used purely for client-side form validation; the backend
 * re-parses and remains the source of truth for stored amounts.
 */
function parseAmountInput(raw: string): number | null {
  const text = raw.trim();
  if (!AMOUNT_FORMAT.test(text)) return null;
  const [wholePart = "0", fractionPart = ""] = text.replace(/,/g, "").split(".");
  const minor = Number(wholePart) * 100 + Number(fractionPart.padEnd(2, "0") || "0");
  return Number.isSafeInteger(minor) ? minor : null;
}

function validateAmount(raw: string): string | null {
  const text = raw.trim();
  if (!text) return "Amount is required.";
  if (!AMOUNT_FORMAT.test(text)) {
    return "Enter an amount like 1250 or 1250.50 (up to 2 decimal places).";
  }
  const minor = parseAmountInput(text);
  if (minor === null) return "Amount is too large.";
  if (minor === 0) return "Amount must be greater than zero.";
  if (minor > MAX_AMOUNT_MINOR) {
    return "Amount exceeds the maximum allowed value (PKR 1,000,000,000).";
  }
  return null;
}

function normalizeAmount(raw: string): string {
  return raw.trim().replace(/,/g, "");
}

function isRealIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const transactionFormSchema = z
  .object({
    type: z.enum(["income", "expense"]),
    amount: z.string().superRefine((value, ctx) => {
      const message = validateAmount(value);
      if (message) ctx.addIssue({ code: "custom", message });
    }),
    categoryChoice: z.string().min(1, "Choose a category."),
    customCategory: z.string(),
    date: z
      .string()
      .min(1, "Date is required.")
      .refine((value) => value.length === 0 || isRealIsoDate(value), "Enter a valid date."),
    description: z.string().trim().max(250, "Description must be at most 250 characters."),
    workspaceId: z.string().min(1, "Choose a workspace."),
  })
  .superRefine((values, ctx) => {
    if (values.categoryChoice !== CUSTOM_CATEGORY) return;
    const trimmed = values.customCategory.trim();
    if (!trimmed) {
      ctx.addIssue({
        code: "custom",
        path: ["customCategory"],
        message: "Category is required.",
      });
    } else if (trimmed.length > 60) {
      ctx.addIssue({
        code: "custom",
        path: ["customCategory"],
        message: "Category must be at most 60 characters.",
      });
    }
  });

type TransactionFormValues = z.infer<typeof transactionFormSchema>;
type FieldName = keyof TransactionFormValues;

const SERVER_FIELD_MAP: Record<string, FieldName> = {
  type: "type",
  amount: "amount",
  category: "categoryChoice",
  date: "date",
  description: "description",
  workspaceId: "workspaceId",
};

const inputClasses =
  "block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:border-rose-500 aria-[invalid=true]:focus:ring-rose-500/20";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
      <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

interface TransactionFormModalProps {
  mode: "create" | "edit";
  transaction: Transaction | null;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  categories: TransactionCategoryUsage[];
  onClose: () => void;
  onSaved: (action: "created" | "updated", workspaceId: string) => void;
}

/**
 * Add/edit transaction dialog. Client-side validation mirrors the backend
 * rules for fast feedback, and API field errors are mapped back onto inputs.
 * The backend still validates everything and owns the stored paisa amount.
 */
export function TransactionFormModal({
  mode,
  transaction,
  workspaces,
  activeWorkspaceId,
  categories,
  onClose,
  onSaved,
}: TransactionFormModalProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const knownCategories = useMemo(() => {
    const names: string[] = [];
    const seen = new Set<string>();
    for (const usage of categories) {
      if (!seen.has(usage.category)) {
        seen.add(usage.category);
        names.push(usage.category);
      }
    }
    if (transaction && !seen.has(transaction.category)) {
      names.push(transaction.category);
    }
    return names;
  }, [categories, transaction]);

  const defaultValues = useMemo<TransactionFormValues>(
    () => ({
      type: transaction?.type ?? "expense",
      amount: transaction?.amount ?? "",
      categoryChoice: transaction
        ? transaction.category
        : knownCategories.length > 0
          ? ""
          : CUSTOM_CATEGORY,
      customCategory: "",
      date: transaction?.date ?? todayKarachi(),
      description: transaction?.description ?? "",
      workspaceId: transaction?.workspaceId ?? activeWorkspaceId,
    }),
    [transaction, knownCategories.length, activeWorkspaceId],
  );

  const {
    register,
    handleSubmit,
    control,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues,
    mode: "onTouched",
  });

  const categoryChoice = useWatch({ control, name: "categoryChoice" });
  const descriptionValue = useWatch({ control, name: "description" }) ?? "";
  const typeValue = useWatch({ control, name: "type" });
  const showCustomCategory = categoryChoice === CUSTOM_CATEGORY;

  const editWorkspaceName =
    workspaces.find((workspace) => workspace.id === transaction?.workspaceId)?.name ?? "Workspace";

  const onSubmit = async (values: TransactionFormValues): Promise<void> => {
    setFormError(null);
    const category =
      values.categoryChoice === CUSTOM_CATEGORY
        ? values.customCategory.trim()
        : values.categoryChoice;
    const payloadBase = {
      type: values.type as TransactionType,
      amount: normalizeAmount(values.amount),
      category,
      description: values.description.trim(),
      date: values.date,
    };

    try {
      if (mode === "edit" && transaction) {
        await updateTransactionRequest(transaction.id, payloadBase);
        onSaved("updated", transaction.workspaceId);
      } else {
        await createTransactionRequest({
          ...payloadBase,
          workspaceId: values.workspaceId,
        });
        onSaved("created", values.workspaceId);
      }
    } catch (error) {
      const details = getApiValidationDetails(error);
      let mappedAll = details.length > 0;

      for (const detail of details) {
        const root = detail.path.split(".")[0] ?? "";
        let field = SERVER_FIELD_MAP[root];
        if (field === "categoryChoice" && getValues("categoryChoice") === CUSTOM_CATEGORY) {
          field = "customCategory";
        }
        if (field) {
          setError(field, { type: "server", message: detail.message });
        } else {
          mappedAll = false;
        }
      }

      if (!mappedAll) setFormError(getApiErrorMessage(error));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={isSubmitting}
      size="lg"
      title={mode === "edit" ? "Edit transaction" : "Add transaction"}
      description={
        mode === "edit"
          ? "Update the recorded details. Workspace and source cannot be changed."
          : "Record money in or out. Amounts are stored in paisa and every total is calculated by the backend."
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <fieldset>
          <legend className="block text-sm font-medium text-slate-800">Type</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <label className="relative cursor-pointer">
              <input
                type="radio"
                value="expense"
                className="peer sr-only"
                {...register("type")}
              />
              <span
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 peer-checked:border-rose-300 peer-checked:bg-rose-50 peer-checked:text-rose-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-600",
                  typeValue === "expense" && "border-rose-300 bg-rose-50 text-rose-700",
                )}
              >
                Expense
                <span className="text-xs font-medium opacity-70">money out</span>
              </span>
            </label>
            <label className="relative cursor-pointer">
              <input
                type="radio"
                value="income"
                className="peer sr-only"
                {...register("type")}
              />
              <span
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 peer-checked:border-emerald-300 peer-checked:bg-emerald-50 peer-checked:text-emerald-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-600",
                  typeValue === "income" && "border-emerald-300 bg-emerald-50 text-emerald-700",
                )}
              >
                Income
                <span className="text-xs font-medium opacity-70">money in</span>
              </span>
            </label>
          </div>
          <FieldError id="txn-type-error" message={errors.type?.message} />
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="txn-amount" className="block text-sm font-medium text-slate-800">
              Amount (PKR)
            </label>
            <div className="relative mt-1.5">
              <span
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400"
                aria-hidden="true"
              >
                PKR
              </span>
              <input
                id="txn-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="1250.50"
                data-autofocus
                aria-invalid={errors.amount ? "true" : "false"}
                aria-describedby={
                  errors.amount ? "txn-amount-error" : "txn-amount-hint"
                }
                className={`${inputClasses} pl-12 tabular-nums`}
                {...register("amount")}
              />
            </div>
            <p id="txn-amount-hint" className="mt-1.5 text-xs text-slate-500">
              Up to 2 decimal places (paisa). Use digits only, e.g. 1250.50.
            </p>
            <FieldError id="txn-amount-error" message={errors.amount?.message} />
          </div>

          <div>
            <label htmlFor="txn-date" className="block text-sm font-medium text-slate-800">
              Date
            </label>
            <input
              id="txn-date"
              type="date"
              aria-invalid={errors.date ? "true" : "false"}
              aria-describedby={errors.date ? "txn-date-error" : undefined}
              className={`${inputClasses} mt-1.5`}
              {...register("date")}
            />
            <FieldError id="txn-date-error" message={errors.date?.message} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="txn-category" className="block text-sm font-medium text-slate-800">
              Category
            </label>
            <select
              id="txn-category"
              aria-invalid={errors.categoryChoice ? "true" : "false"}
              aria-describedby={errors.categoryChoice ? "txn-category-error" : undefined}
              className={`${inputClasses} mt-1.5`}
              {...register("categoryChoice")}
            >
              {knownCategories.length > 0 ? (
                <option value="">Select a category…</option>
              ) : null}
              {knownCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
              <option value={CUSTOM_CATEGORY}>Other — type my own…</option>
            </select>
            <FieldError id="txn-category-error" message={errors.categoryChoice?.message} />
          </div>

          <div>
            <label htmlFor="txn-workspace" className="block text-sm font-medium text-slate-800">
              Workspace
            </label>
            {mode === "edit" ? (
              <p
                id="txn-workspace"
                className="mt-1.5 flex h-[46px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600"
              >
                {editWorkspaceName}
              </p>
            ) : (
              <>
                <select
                  id="txn-workspace"
                  aria-invalid={errors.workspaceId ? "true" : "false"}
                  aria-describedby={errors.workspaceId ? "txn-workspace-error" : "txn-workspace-hint"}
                  className={`${inputClasses} mt-1.5`}
                  {...register("workspaceId")}
                >
                  {workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name}
                      {workspace.type === "business" ? " (Business)" : ""}
                    </option>
                  ))}
                </select>
                <p id="txn-workspace-hint" className="mt-1.5 text-xs text-slate-500">
                  Saving into another workspace switches your active view to it.
                </p>
                <FieldError id="txn-workspace-error" message={errors.workspaceId?.message} />
              </>
            )}
          </div>
        </div>

        {showCustomCategory ? (
          <div>
            <label htmlFor="txn-custom-category" className="block text-sm font-medium text-slate-800">
              Category name
            </label>
            <input
              id="txn-custom-category"
              type="text"
              autoComplete="off"
              maxLength={60}
              placeholder="e.g. Groceries, Salary, Rent"
              aria-invalid={errors.customCategory ? "true" : "false"}
              aria-describedby={
                errors.customCategory ? "txn-custom-category-error" : "txn-custom-category-hint"
              }
              className={`${inputClasses} mt-1.5`}
              {...register("customCategory")}
            />
            <p id="txn-custom-category-hint" className="mt-1.5 text-xs text-slate-500">
              Up to 60 characters. Matching existing names keeps reports tidy.
            </p>
            <FieldError id="txn-custom-category-error" message={errors.customCategory?.message} />
          </div>
        ) : null}

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="txn-description" className="block text-sm font-medium text-slate-800">
              Description <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <span className="text-xs text-slate-400 tabular-nums">
              {descriptionValue.length}/250
            </span>
          </div>
          <textarea
            id="txn-description"
            rows={2}
            maxLength={250}
            placeholder="e.g. Weekly groceries from Imtiaz"
            aria-invalid={errors.description ? "true" : "false"}
            aria-describedby={errors.description ? "txn-description-error" : undefined}
            className={`${inputClasses} mt-1.5 resize-none`}
            {...register("description")}
          />
          <FieldError id="txn-description-error" message={errors.description?.message} />
        </div>

        {formError ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm leading-relaxed text-rose-700"
          >
            {formError}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                Saving…
              </>
            ) : mode === "edit" ? (
              <>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add transaction
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
