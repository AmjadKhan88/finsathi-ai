"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMonthLabel, formatMonthShort } from "@/lib/date";
import { formatPkr, formatPkrCompact } from "@/lib/format";

/** One month of the income-vs-expenses comparison (backend-calculated paisa). */
export interface CashflowDatum {
  /** Month key in `YYYY-MM` format. */
  month: string;
  incomeMinor: number;
  expensesMinor: number;
}

interface CashflowBarChartProps {
  data: CashflowDatum[];
}

/**
 * Picks round axis ticks in whole paisa for the largest value. This only
 * scales axis labels for display — no financial total is computed here.
 */
function niceAxis(maxValue: number): { ceiling: number; ticks: number[] } {
  const safeMax = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
  const rough = safeMax / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const multiplier =
    [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= rough) ?? 10;
  // Steps are at least PKR 1 (100 paisa) and always whole paisa.
  const step = Math.max(100, multiplier * magnitude);
  const stepCount = Math.max(1, Math.ceil(safeMax / (step * 4)));
  const tick = step * stepCount;
  const ceiling = tick * 4;
  return { ceiling, ticks: [0, tick, tick * 2, tick * 3, ceiling] };
}

/** Grouped bar chart comparing backend-calculated monthly income and expenses. */
export function CashflowBarChart({ data }: CashflowBarChartProps) {
  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-slate-500">No monthly data to chart yet.</p>;
  }

  const firstMonth = data[0]?.month ?? "";
  const lastMonth = data[data.length - 1]?.month ?? "";
  const spansYears = firstMonth.slice(0, 4) !== lastMonth.slice(0, 4);

  let maxValue = 0;
  for (const point of data) {
    if (point.incomeMinor > maxValue) maxValue = point.incomeMinor;
    if (point.expensesMinor > maxValue) maxValue = point.expensesMinor;
  }
  const { ceiling, ticks } = niceAxis(maxValue);

  const rangeLabel = `${formatMonthShort(firstMonth, spansYears)} – ${formatMonthShort(lastMonth, true)}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
          Income
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden="true" />
          Expenses
        </span>
        <span className="ml-auto text-slate-400">{rangeLabel}</span>
      </div>

      <div
        className="h-64 w-full"
        role="img"
        aria-label={`Grouped bar chart comparing monthly recorded income and expenses from ${formatMonthLabel(firstMonth)} to ${formatMonthLabel(lastMonth)}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              dy={8}
              tick={{ fill: "#64748b", fontSize: 12 }}
              tickFormatter={(value) => formatMonthShort(String(value), spansYears)}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={68}
              ticks={ticks}
              domain={[0, ceiling]}
              tick={{ fill: "#64748b", fontSize: 11 }}
              tickFormatter={(value) => formatPkrCompact(Number(value))}
            />
            <Tooltip
              cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
              formatter={(value, name) => [
                formatPkr(Number(value)),
                name === "incomeMinor" ? "Income" : "Expenses",
              ]}
              labelFormatter={(label) => formatMonthLabel(String(label))}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid #e2e8f0",
                boxShadow: "0 10px 25px -12px rgba(15, 23, 42, 0.25)",
                fontSize: 12,
              }}
            />
            <Bar dataKey="incomeMinor" name="incomeMinor" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expensesMinor" name="expensesMinor" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
