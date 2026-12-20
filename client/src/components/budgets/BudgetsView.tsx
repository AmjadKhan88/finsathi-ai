"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Wallet } from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { BudgetProgress } from "@/components/dashboard/BudgetProgress";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { Skeleton } from "@/components/shared/Skeleton";
import { PageHeader } from "@/components/shared/PageHeader";
import { useSession } from "@/context/session-context";
import { useToast } from "@/context/ToastProvider";
import { getApiErrorMessage } from "@/lib/api";
import { currentMonthKarachi, isMonthKey } from "@/lib/date";
import { formatPkr } from "@/lib/format";
import { createBudget, fetchBudgets, updateBudget, type BudgetProgress as Budget } from "@/services/analytics.service";

export const fieldClass = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm";

export function BudgetsView() {
  const { activeWorkspace } = useSession();
  return <AppShell><RequireAuth>{activeWorkspace
    ? <BudgetWorkspace key={activeWorkspace.id} workspaceId={activeWorkspace.id} />
    : <p>No workspace available.</p>}</RequireAuth></AppShell>;
}

function BudgetWorkspace({ workspaceId }: { workspaceId: string }) {
  const notify = useToast();
  const [month, setMonth] = useState(currentMonthKarachi);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: string; budgets?: Budget[]; error?: string }>();
  const [editing, setEditing] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const key = month + ":" + reload;
  useEffect(() => {
    let active = true;
    fetchBudgets(workspaceId, month).then(data => {
      if (active) setResult({ key, budgets: data.budgets });
    }).catch((err: unknown) => {
      if (active) setResult({ key, error: getApiErrorMessage(err) });
    });
    return () => { active = false; };
  }, [workspaceId, month, key]);
  const current = result?.key === key ? result : undefined;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    try {
      if (editing === "new") await createBudget({ workspaceId, month, category, amount });
      else if (editing) await updateBudget(editing, workspaceId, amount);
      setEditing(null);
      setReload(v => v + 1);
      notify("Budget saved.");
    } catch (err) { setError(getApiErrorMessage(err)); }
    finally { setSaving(false); }
  };
  const open = (budget?: Budget) => {
    setEditing(budget?.id ?? "new");
    setCategory(budget?.category ?? "");
    setAmount(budget ? String(budget.limitMinor / 100) : "");
    setError(undefined);
  };
  return <div className="space-y-6">
    <PageHeader eyebrow="Planning" title="Monthly budgets" description="Set category limits and compare recorded spending each month."
      actions={<Button onClick={() => open()} disabled={saving}><Plus className="h-4 w-4" /> New budget</Button>} />
    <label className="flex items-center gap-2 text-sm font-medium">Month
      <input type="month" value={month} disabled={saving} className={fieldClass + " max-w-48"}
        onChange={e => { if (isMonthKey(e.target.value)) { setMonth(e.target.value); setEditing(null); } }} />
    </label>
    {editing && <Card><CardHeader title={editing === "new" ? "Create budget" : "Edit budget limit"} description={month} />
      <form onSubmit={e => void submit(e)} className="space-y-3 px-5 pb-5 pt-4">
        <label className="block space-y-1 text-sm">Category
          <input required maxLength={60} disabled={editing !== "new"} value={category}
            onChange={e => setCategory(e.target.value)} className={fieldClass} /></label>
        <label className="block space-y-1 text-sm">Monthly limit (PKR)
          <input required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} className={fieldClass} /></label>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex gap-2"><Button type="submit" disabled={saving}>Save budget</Button>
          <Button variant="secondary" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button></div>
      </form></Card>}
    {!current ? <Skeleton label="Loading budgets" /> : current.error
      ? <Card className="space-y-2 p-5"><p role="alert">{current.error}</p><Button onClick={() => setReload(v => v + 1)}>Retry</Button></Card>
      : current.budgets?.length ? <div className="grid gap-4 lg:grid-cols-2">
        {current.budgets.map(b => <Card key={b.id} className="space-y-4 p-5">
          <BudgetProgress name={b.category} spentMinor={b.spentMinor} limitMinor={b.limitMinor} usedPct={b.usedPct}
            color={b.status === "exceeded" ? "#e11d48" : b.status === "approaching" ? "#d97706" : "#059669"} />
          <p className="text-sm text-slate-700">{b.remainingMinor < 0 ? "Over limit by " : "Remaining "}
            {formatPkr(Math.abs(b.remainingMinor))}</p>
          <p className="text-xs text-slate-500">Previous month spent {formatPkr(b.previousSpentMinor)}
            {b.previousLimitMinor === null ? " · No previous limit" : " of " + formatPkr(b.previousLimitMinor)}</p>
          <Button variant="secondary" size="sm" onClick={() => open(b)}>Edit limit</Button>
        </Card>)}
      </div> : <Card className="flex items-center gap-3 p-6 text-sm text-slate-600"><Wallet className="h-5 w-5" />
        No budgets for this month yet.</Card>}
  </div>;
}
