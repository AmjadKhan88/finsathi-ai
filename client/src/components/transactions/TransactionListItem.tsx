import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatCalendarDate, formatPkr } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/types";

interface TransactionListItemProps {
  transaction: Transaction;
}

/** Compact read-only row used for the dashboard's recent activity list. */
export function TransactionListItem({ transaction }: TransactionListItemProps) {
  const isIncome = transaction.type === "income";
  const Icon = isIncome ? ArrowDownRight : ArrowUpRight;
  const signedMinor = isIncome ? transaction.amountMinor : -transaction.amountMinor;
  const hasDescription = transaction.description.trim().length > 0;

  return (
    <li className="flex items-center gap-3 py-3.5">
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
          isIncome ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500",
        )}
        aria-hidden="true"
      >
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate text-sm font-semibold",
            hasDescription ? "text-slate-900" : "text-slate-600",
          )}
        >
          {hasDescription ? transaction.description : transaction.category}
        </p>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {hasDescription ? `${transaction.category} · ` : null}
          {formatCalendarDate(transaction.date)}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p
          className={cn(
            "text-sm font-semibold tabular-nums",
            isIncome ? "text-emerald-700" : "text-slate-900",
          )}
        >
          {formatPkr(signedMinor, { showSign: true })}
        </p>
        <p className="mt-0.5 text-xs capitalize text-slate-400">{transaction.type}</p>
      </div>
    </li>
  );
}
