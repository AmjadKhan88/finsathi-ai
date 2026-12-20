"use client";

import { LoaderCircle } from "lucide-react";
import { useApiHealth } from "@/hooks/useApiHealth";
import { cn } from "@/lib/utils";

/**
 * Compact live indicator for the backend. Clicking it re-checks `/api/health`.
 */
export function ApiStatusPill() {
  const { status, health, error, refresh } = useApiHealth();

  const label =
    status === "checking"
      ? "Checking API"
      : status === "online"
        ? "API online"
        : "API offline";

  const detail =
    status === "checking"
      ? "Contacting the FinSathi API…"
      : status === "online"
        ? `Connected to the FinSathi API (database: ${health?.db.replace(/_/g, " ") ?? "unknown"}). Click to re-check.`
        : `${error ?? "The FinSathi API is unreachable."} Click to retry.`;

  return (
    <button
      type="button"
      onClick={refresh}
      title={detail}
      aria-label={`${detail} Status: ${label}.`}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600",
        status === "online" && "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
        status === "offline" && "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
        status === "checking" && "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
      )}
    >
      {status === "checking" ? (
        <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <span
          className={cn(
            "relative flex h-2 w-2",
          )}
          aria-hidden="true"
        >
          <span
            className={cn(
              "absolute inline-flex h-full w-full rounded-full opacity-60",
              status === "online" ? "animate-ping bg-emerald-400" : "bg-rose-400",
            )}
          />
          <span
            className={cn(
              "relative inline-flex h-2 w-2 rounded-full",
              status === "online" ? "bg-emerald-500" : "bg-rose-500",
            )}
          />
        </span>
      )}
      <span>{label}</span>
    </button>
  );
}
