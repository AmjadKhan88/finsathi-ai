"use client";

import { ArrowDownRight, ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/shared/Badge";
import { formatCalendarDate, formatPkr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/types";

interface TransactionRowProps {
  transaction: Transaction;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  disabled?: boolean;
}

/** Human label for a transaction used in aria labels and confirm messages. */
export function transactionLabel(transaction: Transaction): string {
  return transaction.description.trim() || transaction.category;
}

/** One table row in the real transaction ledger with edit/delete actions. */
export function TransactionRow({
  transaction,
  onEdit,
  onDelete,
  disabled = false,
}: TransactionRowProps) {
  const isIncome = transaction.type === "income";
  const Icon = isIncome ? ArrowDownRight : ArrowUpRight;
  const signedMinor = isIncome ? transaction.amountMinor : -transaction.amountMinor;
  const label = transactionLabel(transaction);

  return (
    <tr className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/70">
      <td className="whitespace-nowrap py-3.5 pl-5 pr-3 text-sm text-slate-600 sm:pl-6">
        <time dateTime={transaction.date}>{formatCalendarDate(transaction.date)}</time>
      </td>
      <td className="min-w-[180px] py-3.5 pr-4">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              isIncome ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500",
            )}
            aria-hidden="true"
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "truncate text-sm font-semibold",
                transaction.description ? "text-slate-900" : "text-slate-400",
              )}
              title={label}
            >
              {transaction.description || "No description"}
            </p>
            <p className="mt-0.5 text-xs capitalize text-slate-400">
              {transaction.source === "manual" ? "Manual entry" : `Imported · ${transaction.source.toUpperCase()}`}
            </p>
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap py-3.5 pr-4">
        <span className="inline-flex max-w-[180px] truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
          {transaction.category}
        </span>
      </td>
      <td className="whitespace-nowrap py-3.5 pr-4">
        <Badge tone={isIncome ? "emerald" : "amber"} dot>
          {isIncome ? "Income" : "Expense"}
        </Badge>
      </td>
      <td
        className={cn(
          "whitespace-nowrap py-3.5 pr-4 text-right text-sm font-semibold tabular-nums",
          isIncome ? "text-emerald-700" : "text-slate-900",
        )}
      >
        {formatPkr(signedMinor, { showSign: true })}
      </td>
      <td className="whitespace-nowrap py-3.5 pl-1 pr-4 text-right sm:pr-6">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(transaction)}
            disabled={disabled}
            aria-label={`Edit transaction: ${label}`}
            title="Edit transaction"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:pointer-events-none disabled:opacity-50"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(transaction)}
            disabled={disabled}
            aria-label={`Delete transaction: ${label}`}
            title="Delete transaction"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:pointer-events-none disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}
