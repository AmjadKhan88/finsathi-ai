"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  Info,
  Percent,
  PiggyBank,
  ReceiptText,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { BusinessDashboard } from "@/components/business/BusinessView";
import { CashflowBarChart } from "@/components/charts/CashflowBarChart";
import { SpendingDonut } from "@/components/charts/SpendingDonut";
import { StatCard } from "@/components/dashboard/StatCard";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/shared/Badge";
import { Button, buttonClasses } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { PageHeader } from "@/components/shared/PageHeader";
import { TransactionListItem } from "@/components/transactions/TransactionListItem";
import { useSession } from "@/context/session-context";
import { getApiErrorMessage } from "@/lib/api";
import {
  currentMonthKarachi,
  formatMonthLabel,
  isMonthKey,
  monthRange,
  shiftMonth,
} from "@/lib/date";
import { formatPct, formatPkr } from "@/lib/format";
import { fetchCategoryBreakdown, fetchFinancialSummary, fetchMonthlyComparison } from "@/services/finance.service";
import { listTransactionsRequest } from "@/services/transactions.service";
import type {
  CategoryBreakdown,
  FinancialSummary,
  MonthlyComparisonPoint,
  TransactionListResult,
  Workspace,
} from "@/types";

const RECENT_LIMIT = 5;
const CHART_MONTHS = 6;

interface DashboardData {
  summary: FinancialSummary;
  comparison: MonthlyComparisonPoint[];
  breakdown: CategoryBreakdown;
  recent: TransactionListResult;
}

interface SettledDashboard {
  key: string;
  data?: DashboardData;
  error?: string;
}

/** Real, backend-calculated dashboard for the signed-in user's active workspace. */
export function DashboardView() {
  return (
    <AppShell>
      <RequireAuth>
        <DashboardWorkspace />
      </RequireAuth>
    </AppShell>
  );
}

function DashboardWorkspace() {
  const { activeWorkspace } = useSession();

  if (!activeWorkspace) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">No workspace available</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account does not have a workspace yet. Refresh the page or create a business workspace
          from the top bar to get started.
        </p>
      </Card>
    );
  }

  if (activeWorkspace.type === "business") {
    return <div className="space-y-6">
      <PageHeader eyebrow="Overview" title="Business dashboard" description={activeWorkspace.name} />
      <BusinessDashboard key={activeWorkspace.id} workspaceId={activeWorkspace.id} />
    </div>;
  }
  return <DashboardContent key={activeWorkspace.id} workspace={activeWorkspace} />;
}

function DashboardContent({ workspace }: { workspace: Workspace }) {
  const [month, setMonth] = useState(() => currentMonthKarachi());
  const [reloadKey, setReloadKey] = useState(0);
  const [settled, setSettled] = useState<SettledDashboard | null>(null);

  const safeMonth = isMonthKey(month) ? month : currentMonthKarachi();
  const range = useMemo(() => monthRange(safeMonth), [safeMonth]);
  const chartStart = useMemo(() => monthRange(shiftMonth(safeMonth, -(CHART_MONTHS - 1))).from, [safeMonth]);
  const requestKey = `${reloadKey}:${workspace.id}:${safeMonth}`;

  // Each figure comes from its own backend endpoint; nothing is summed or
  // derived in the browser. Loading is derived from whether this key settled.
  useEffect(() => {
    let cancelled = false;
    const base = { workspaceId: workspace.id };

    Promise.all([
      fetchFinancialSummary({ ...base, from: range.from, to: range.to }),
      fetchMonthlyComparison({ ...base, from: chartStart, to: range.to }),
      fetchCategoryBreakdown({ ...base, from: range.from, to: range.to, type: "expense" }),
      listTransactionsRequest({ workspaceId: workspace.id, page: 1, limit: RECENT_LIMIT }),
    ])
      .then(([summary, comparison, breakdown, recent]) => {
        if (cancelled) return;
        setSettled({ key: requestKey, data: { summary, comparison, breakdown, recent } });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSettled({ key: requestKey, error: getApiErrorMessage(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [workspace.id, safeMonth, range, chartStart, requestKey]);

  const current = settled?.key === requestKey ? settled : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;
  const isLoading = current === null;

  const retry = (): void => setReloadKey((value) => value + 1);
  const monthLabel = formatMonthLabel(safeMonth);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Personal dashboard"
        description={`Recorded income, expenses and cash flow for ${workspace.name}, calculated by the FinSathi backend for the month you pick.`}
        actions={
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm">
            <CalendarDays className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <label htmlFor="dashboard-month" className="text-xs font-semibold text-slate-600">
              Month
            </label>
            <input
              id="dashboard-month"
              type="month"
              value={safeMonth}
              onChange={(event) => {
                const next = event.target.value;
                if (isMonthKey(next)) setMonth(next);
              }}
              className="rounded-lg bg-transparent py-1 text-sm font-semibold text-slate-900 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            />
          </div>
        }
      />

      <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
        <p>
          <span className="font-semibold text-slate-800">Recorded figures, not bank data.</span>{" "}
          Every number is calculated by the FinSathi backend from the income and expenses you enter
          in this workspace. Nothing is fetched from your bank, and recorded balances are not
          bank-verified.
        </p>
      </div>

      {isLoading ? (
        <DashboardSkeleton />
      ) : error || !data ? (
        <Card>
          <div role="alert" className="flex flex-col items-center px-5 py-14 text-center sm:px-6">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <CircleAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-sm font-semibold text-slate-900">
              Could not load your dashboard
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-500">
              {error ?? "The FinSathi API returned no data for this month."}
            </p>
            <Button variant="secondary" onClick={retry} className="mt-4">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        </Card>
      ) : (
        <DashboardBody workspace={workspace} month={safeMonth} monthLabel={monthLabel} data={data} />
      )}
    </div>
  );
}

interface DashboardBodyProps {
  workspace: Workspace;
  month: string;
  monthLabel: string;
  data: DashboardData;
}

function DashboardBody({ workspace, month, monthLabel, data }: DashboardBodyProps) {
  const { summary, comparison, breakdown, recent } = data;

  const savingsRate = summary.savingsRatePct;
  const savingsValue = savingsRate === null ? "—" : formatPct(savingsRate);
  const savingsHelper =
    savingsRate === null
      ? "Not available — no income recorded this month"
      : savingsRate < 0
        ? "Expenses exceeded recorded income this month"
        : "Share of recorded income kept this month";

  const hasCashflow = comparison.some(
    (point) => point.incomeMinor > 0 || point.expensesMinor > 0,
  );
  const hasExpenses = breakdown.totalMinor > 0 && breakdown.categories.length > 0;

  return (
    <div className="space-y-6">
      <section aria-label="Monthly summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total income"
          value={formatPkr(summary.incomeMinor, { showSign: true })}
          helper={`${summary.incomeCount} income ${summary.incomeCount === 1 ? "entry" : "entries"} in ${monthLabel}`}
          icon={TrendingUp}
          tone="emerald"
          badge={null}
        />
        <StatCard
          label="Total expenses"
          value={formatPkr(summary.expensesMinor)}
          helper={`${summary.expenseCount} expense ${summary.expenseCount === 1 ? "entry" : "entries"} in ${monthLabel}`}
          icon={ReceiptText}
          tone="amber"
          badge={null}
        />
        <StatCard
          label="Recorded net balance"
          value={formatPkr(summary.balanceMinor, { showSign: true })}
          helper="Income minus expenses · not a bank balance"
          icon={PiggyBank}
          tone={summary.balanceMinor < 0 ? "rose" : "sky"}
          badge={null}
        />
        <StatCard
          label="Savings rate"
          value={savingsValue}
          helper={savingsHelper}
          icon={Percent}
          tone={savingsRate !== null && savingsRate < 0 ? "rose" : "sky"}
          badge={null}
        />
      </section>

      <section aria-label="Trends and breakdown" className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Income vs expenses"
            description={`Monthly recorded totals for the ${CHART_MONTHS} months ending ${monthLabel}`}
          />
          <div className="px-5 pb-5 pt-5 sm:px-6 sm:pb-6">
            {hasCashflow ? (
              <CashflowBarChart data={comparison} />
            ) : (
              <ChartEmptyState
                title="No activity in this window yet"
                text={`No income or expenses are recorded between ${formatMonthLabel(monthRange(shiftMonth(month, -(CHART_MONTHS - 1))).from.slice(0, 7))} and ${monthLabel}.`}
              />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Where expenses went"
            description={`Share of recorded expenses in ${monthLabel}`}
          />
          <div className="px-5 pb-6 pt-5 sm:px-6">
            {hasExpenses ? (
              <SpendingDonut
                categories={breakdown.categories}
                totalMinor={breakdown.totalMinor}
                centerLabel="Recorded expenses"
                periodLabel={monthLabel}
              />
            ) : (
              <ChartEmptyState
                title="No expenses this month"
                text={`No expenses are recorded in ${monthLabel}, so there is no category breakdown to show.`}
              />
            )}
          </div>
        </Card>
      </section>

      <section aria-label="Recent activity">
        <Card>
          <CardHeader
            title="Recent transactions"
            description={`Latest entries recorded in ${workspace.name}`}
            action={
              <Link
                href="/transactions"
                className="text-sm font-semibold text-emerald-700 underline-offset-4 hover:text-emerald-800 hover:underline"
              >
                View all
              </Link>
            }
          />
          {recent.items.length > 0 ? (
            <div className="px-5 pb-3 pt-1 sm:px-6">
              <ul className="divide-y divide-slate-100">
                {recent.items.map((transaction) => (
                  <TransactionListItem key={transaction.id} transaction={transaction} />
                ))}
              </ul>
            </div>
          ) : (
            <div className="px-5 pb-6 pt-4 sm:px-6">
              <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <ReceiptText className="h-5 w-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-900">No transactions yet</p>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  Record your first income or expense in {workspace.name} to see real totals,
                  savings rate and charts here.
                </p>
                <Link
                  href="/transactions"
                  className={buttonClasses({ variant: "primary", size: "sm", className: "mt-4" })}
                >
                  Go to transactions
                </Link>
              </div>
            </div>
          )}
        </Card>
      </section>

      <section className="relative overflow-hidden rounded-2xl bg-slate-950 px-6 py-7 text-white shadow-sm sm:px-8">
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <Badge tone="amber" className="bg-amber-400/10 text-amber-200 ring-amber-300/20">
                Planned · Milestone 5
              </Badge>
            </div>
            <h2 className="mt-3 text-xl font-bold tracking-tight">
              Ask your money questions in English or Urdu
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              The AI agent will answer from your saved transactions using read-only backend tools —
              and show the numbers behind every answer.
            </p>
          </div>
          <Link href="/ai-agent" className={buttonClasses({ variant: "inverse", size: "md" })}>
            Preview the AI agent
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function ChartEmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <ReceiptText className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-xs text-sm leading-relaxed text-slate-500">{text}</p>
      <Link
        href="/transactions"
        className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-4" })}
      >
        Record a transaction
      </Link>
    </div>
  );
}

/** Loading placeholder shaped like the final dashboard layout. */
function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <span className="sr-only" role="status">
        Loading dashboard data…
      </span>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="h-4 w-28 rounded bg-slate-100" />
              <div className="h-9 w-9 rounded-xl bg-slate-100" />
            </div>
            <div className="mt-4 h-7 w-36 rounded bg-slate-100" />
            <div className="mt-2.5 h-3 w-40 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3" aria-hidden="true">
        <div className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
          <div className="h-5 w-40 rounded bg-slate-100" />
          <div className="mt-2 h-3.5 w-64 rounded bg-slate-100" />
          <div className="mt-6 h-64 rounded-xl bg-slate-100" />
        </div>
        <div className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="h-5 w-44 rounded bg-slate-100" />
          <div className="mt-2 h-3.5 w-52 rounded bg-slate-100" />
          <div className="mx-auto mt-6 h-56 w-56 max-w-full rounded-full bg-slate-100" />
        </div>
      </div>

      <div
        className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"
        aria-hidden="true"
      >
        <div className="h-5 w-44 rounded bg-slate-100" />
        <div className="mt-2 h-3.5 w-56 rounded bg-slate-100" />
        <div className="mt-5 space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/3 rounded bg-slate-100" />
                <div className="h-3 w-1/4 rounded bg-slate-100" />
              </div>
              <div className="h-3.5 w-24 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
