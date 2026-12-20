"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatPct, formatPkr } from "@/lib/format";
import type { CategoryBreakdownItem } from "@/types";

/** Categorical palette cycled across slices; purely presentational. */
const SLICE_COLORS = [
  "#059669",
  "#0d9488",
  "#0284c7",
  "#d97706",
  "#e11d48",
  "#7c3aed",
  "#0891b2",
  "#ea580c",
  "#4f46e5",
  "#be123c",
  "#65a30d",
  "#64748b",
];

interface SpendingDonutProps {
  categories: CategoryBreakdownItem[];
  totalMinor: number;
  centerLabel?: string;
  /** Month/period wording used only in the chart's accessibility label. */
  periodLabel?: string;
}

/** Category breakdown donut fed by `/api/finance/category-breakdown`. */
export function SpendingDonut({
  categories,
  totalMinor,
  centerLabel = "Recorded expenses",
  periodLabel,
}: SpendingDonutProps) {
  if (categories.length === 0) return null;

  const slices = categories.map((item, index) => ({
    ...item,
    color: SLICE_COLORS[index % SLICE_COLORS.length] ?? "#059669",
  }));

  return (
    <div>
      <div
        className="relative mx-auto h-56 w-full max-w-[260px]"
        role="img"
        aria-label={`Donut chart of recorded expenses by category${periodLabel ? ` for ${periodLabel}` : ""}. Exact amounts are listed below.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="amountMinor"
              nameKey="category"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={88}
              paddingAngle={2}
              stroke="none"
            >
              {slices.map((entry) => (
                <Cell key={entry.category} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [formatPkr(Number(value)), String(name)]}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid #e2e8f0",
                boxShadow: "0 10px 25px -12px rgba(15, 23, 42, 0.25)",
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center"
          aria-hidden="true"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {centerLabel}
          </span>
          <span className="mt-0.5 text-[15px] font-bold tracking-tight text-slate-900 tabular-nums">
            {formatPkr(totalMinor)}
          </span>
        </div>
      </div>

      <ul className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
        {slices.map((item) => (
          <li key={item.category} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-slate-600">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span className="truncate" title={item.category}>
                {item.category}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-semibold text-slate-900 tabular-nums">
                {formatPkr(item.amountMinor)}
              </span>
              <span className="block text-[11px] text-slate-500 tabular-nums">
                {formatPct(item.sharePct)} · {item.transactionCount}{" "}
                {item.transactionCount === 1 ? "entry" : "entries"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
