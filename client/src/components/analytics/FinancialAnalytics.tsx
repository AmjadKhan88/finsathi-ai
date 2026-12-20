"use client";

import { useEffect, useState } from "react";
import { CircleAlert, Download, Sparkles, Percent, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import { CashflowBarChart } from "@/components/charts/CashflowBarChart";
import { SpendingDonut } from "@/components/charts/SpendingDonut";
import { StatCard } from "@/components/dashboard/StatCard";
import { Button } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { Skeleton } from "@/components/shared/Skeleton";
import { TransactionListItem } from "@/components/transactions/TransactionListItem";
import { getApiErrorMessage } from "@/lib/api";
import { currentMonthKarachi, isMonthKey, monthRange } from "@/lib/date";
import { formatPkr, formatPct } from "@/lib/format";
import { downloadReport, fetchInsightCommentary, fetchReport, type MonthlyReport } from "@/services/analytics.service";
import { listTransactionsRequest } from "@/services/transactions.service";
import type { Transaction } from "@/types";

export function FinancialAnalytics({ workspaceId, revision = 0 }: { workspaceId: string; revision?: number }) {
  const [month, setMonth] = useState(currentMonthKarachi);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: string; report?: MonthlyReport; recent?: Transaction[]; error?: string }>();
  const [downloadError, setDownloadError] = useState<string>();
  const [commentary, setCommentary] = useState<{ key: string; items?: Array<{ insightIndex: number; explanation: string }>; error?: string }>();
  const [generating, setGenerating] = useState(false);
  const key = workspaceId + ":" + month + ":" + reload + ":" + revision;
  useEffect(() => {
    let active = true;
    const range = monthRange(month);
    Promise.all([
      fetchReport(workspaceId, month),
      listTransactionsRequest({ workspaceId, ...range, page: 1, limit: 8 }),
    ]).then(([report, recent]) => {
      if (active) setResult({ key, report, recent: recent.items });
    }).catch((err: unknown) => {
      if (active) setResult({ key, error: getApiErrorMessage(err) });
    });
    return () => { active = false; };
  }, [workspaceId, month, key]);
  const current = result?.key === key ? result : undefined;
  const report = current?.report;
  const download = async () => {
    setDownloadError(undefined);
    try { await downloadReport(workspaceId, month); }
    catch (err) { setDownloadError(getApiErrorMessage(err)); }
  };
  const explain = async () => {
    setGenerating(true);
    try {
      const response = await fetchInsightCommentary(workspaceId, month);
      setCommentary({ key, items: response.commentary });
    } catch (err) { setCommentary({ key, error: getApiErrorMessage(err) }); }
    finally { setGenerating(false); }
  };
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        Report month
        <input type="month" value={month} onChange={e => { if (isMonthKey(e.target.value)) setMonth(e.target.value); }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2" />
      </label>
      <Button variant="secondary" disabled={!report} onClick={() => void download()}><Download className="h-4 w-4" /> Download CSV</Button>
    </div>
    {downloadError && <p role="alert" className="text-sm text-rose-700">{downloadError}</p>}
    {!current ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} rows={2} label="Loading financial report" />)}
    </div>
      : current.error ? <Card className="space-y-3 p-5"><p role="alert" className="text-rose-700">{current.error}</p>
        <Button variant="secondary" onClick={() => setReload(v => v + 1)}>Try again</Button></Card>
      : report && <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total income" value={formatPkr(report.summary.incomeMinor)} helper={month} icon={TrendingUp} tone="emerald" badge={null} />
          <StatCard label="Total expenses" value={formatPkr(report.summary.expensesMinor)} helper={month} icon={ReceiptText} tone="amber" badge={null} />
          <StatCard label="Recorded balance" value={formatPkr(report.summary.balanceMinor)} helper="Net cash flow for month" icon={Wallet} tone={report.summary.balanceMinor < 0 ? "rose" : "sky"} badge={null} />
          <StatCard label="Savings rate" value={report.summary.savingsRatePct === null ? "—" : formatPct(report.summary.savingsRatePct)}
            helper={report.summary.savingsRatePct === null ? "No income recorded" : "Share of recorded income retained"} icon={Percent} tone="sky" badge={null} />
        </section>
        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Income and expense trends" description="Six months of recorded cash flow." />
            <div className="px-5 pb-6 pt-5"><CashflowBarChart data={report.comparison} /></div>
          </Card>
          <Card>
            <CardHeader title="Expense categories" description={month} />
            <div className="space-y-3 px-5 pb-5 pt-4">
              {report.breakdown.totalMinor > 0 ? <>
                <SpendingDonut categories={report.breakdown.categories} totalMinor={report.breakdown.totalMinor} periodLabel={month} />
                <ul className="space-y-1 text-sm">{report.breakdown.categories.map(c =>
                  <li key={c.category} className="flex justify-between gap-2"><span>{c.category}</span><span>{formatPkr(c.amountMinor)}</span></li>)}</ul>
              </> : <p className="text-sm text-slate-500">No expenses recorded for this month.</p>}
            </div>
          </Card>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          {report.revenueBreakdown.categories.length > 0 && <Card>
            <CardHeader title="Income by category" description={month} />
            <ul className="space-y-2 px-5 pb-5 pt-4 text-sm">{report.revenueBreakdown.categories.map(c =>
              <li key={c.category} className="flex justify-between gap-2"><span>{c.category}</span><span>{formatPkr(c.amountMinor)}</span></li>)}</ul>
          </Card>}
          <Card>
            <CardHeader title="Financial insights" description="Calculated from recorded transactions and budgets." />
            <ul className="space-y-3 px-5 pb-5 pt-4 text-sm text-slate-700">
              {report.insights.length ? report.insights.map((insight, i) => <li key={i} className="flex gap-2">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{insight.message}</li>)
                : <li>More recorded activity is needed for insights.</li>}
            </ul>
            {report.insights.length > 0 && <div className="space-y-2 px-5 pb-5">
              <Button variant="secondary" size="sm" disabled={generating} onClick={() => void explain()}>
                <Sparkles className="h-4 w-4" /> {generating ? "Generating…" : "Explain with AI"}
              </Button>
              {commentary?.key === key && commentary.error && <p role="alert" className="text-sm text-rose-700">{commentary.error}</p>}
              {commentary?.key === key && commentary.items?.map((item, i) => <p key={i} className="text-sm text-slate-600">
                {report.insights[item.insightIndex]?.message} {item.explanation}
              </p>)}
            </div>}
          </Card>
          <Card>
            <CardHeader title="Recent transactions" description="Entries in the selected month." />
            <ul className="divide-y divide-slate-100 px-5 pb-3">
              {current.recent?.length ? current.recent.map(t => <TransactionListItem key={t.id} transaction={t} />)
                : <li className="py-6 text-sm text-slate-500">No transactions for this month.</li>}
            </ul>
          </Card>
        </div>
        <Card>
          <CardHeader title="Monthly cash flow report" description="Recorded amounts in PKR." />
          <div className="overflow-x-auto px-5 pb-5 pt-4">
            <table className="w-full text-left text-sm"><thead className="text-slate-500"><tr>
              <th>Month</th><th>Income</th><th>Expenses</th><th>Net</th>
            </tr></thead><tbody>{report.comparison.map(m => <tr key={m.month} className="border-t border-slate-100">
              <td className="py-3">{m.month}</td><td>{formatPkr(m.incomeMinor)}</td>
              <td>{formatPkr(m.expensesMinor)}</td><td>{formatPkr(m.balanceMinor)}</td>
            </tr>)}</tbody></table>
          </div>
        </Card>
      </>}
  </div>;
}
