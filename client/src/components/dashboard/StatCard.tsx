import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "emerald" | "amber" | "sky" | "rose" | "violet";

const TONE_CLASSES: Record<StatTone, string> = {
  emerald: "bg-emerald-50 text-emerald-600 ring-emerald-600/10",
  amber: "bg-amber-50 text-amber-600 ring-amber-600/10",
  sky: "bg-sky-50 text-sky-600 ring-sky-600/10",
  rose: "bg-rose-50 text-rose-600 ring-rose-600/10",
  violet: "bg-violet-50 text-violet-600 ring-violet-600/10",
};

interface StatCardProps {
  label: string;
  value: string;
  helper: string;
  icon: LucideIcon;
  tone?: StatTone;
  /**
   * Small pill shown next to the helper. Defaults to "Sample" so preview
   * pages stay honestly labelled; real API-backed cards pass `null`.
   */
  badge?: string | null;
}

/** Headline metric tile used on the dashboard and other preview pages. */
export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = "emerald",
  badge = null,
}: StatCardProps) {
  return (
    <div className="surface-card relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
            TONE_CLASSES[tone],
          )}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-navy-950 tabular-nums">{value}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <p className="text-xs text-slate-500">{helper}</p>
        {badge ? (
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            {badge}
          </span>
        ) : null}
      </div>
    </div>
  );
}
