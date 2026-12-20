import { Badge, type BadgeTone } from "@/components/shared/Badge";
import { formatPkr } from "@/lib/format";

interface BudgetProgressProps {
  name: string;
  spentMinor: number;
  limitMinor: number;
  /** Pre-computed sample percentage; the backend will own this in real data. */
  usedPct: number;
  color: string;
}

function getStatus(usedPct: number): { label: string; tone: BadgeTone } {
  if (usedPct >= 100) return { label: "Limit reached", tone: "rose" };
  if (usedPct >= 80) return { label: "Close to limit", tone: "amber" };
  return { label: "On track", tone: "emerald" };
}

/** One category budget row: name, status, progress bar, and PKR amounts. */
export function BudgetProgress({ name, spentMinor, limitMinor, usedPct, color }: BudgetProgressProps) {
  const status = getStatus(usedPct);
  const barWidth = Math.min(Math.max(usedPct, 0), 100);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <span className="truncate text-sm font-medium text-slate-800">{name}</span>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-label={`${name} sample budget used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={usedPct}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${barWidth}%`, backgroundColor: color }}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-3 text-xs text-slate-500 tabular-nums">
        <span>
          {formatPkr(spentMinor)} <span className="text-slate-400">of</span> {formatPkr(limitMinor)}
        </span>
        <span className="font-semibold text-slate-700">{usedPct}%</span>
      </div>
    </div>
  );
}
