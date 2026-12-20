"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/shared/Badge";
import { Button } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { useToast } from "@/context/ToastProvider";
import { getApiErrorMessage } from "@/lib/api";
import { todayKarachi } from "@/lib/date";
import { formatPkr } from "@/lib/format";
import {
  createInvoice, fetchInvoices, recordPayment, reversePayment, type Invoice,
} from "@/services/analytics.service";

const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm";

export function InvoicePanel({ workspaceId, onChanged }: { workspaceId: string; onChanged: () => void }) {
  const notify = useToast();
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: number; invoices: Invoice[]; receivableMinor: number; payableMinor: number; error?: string }>();
  const [mode, setMode] = useState<"new" | "payment" | null>(null);
  const [selected, setSelected] = useState<Invoice>();
  const [direction, setDirection] = useState<Invoice["direction"]>("receivable");
  const [counterparty, setCounterparty] = useState("");
  const [number, setNumber] = useState("");
  const [category, setCategory] = useState("Business");
  const [issuedDate, setIssuedDate] = useState(todayKarachi);
  const [dueDate, setDueDate] = useState(todayKarachi);
  const [paymentDate, setPaymentDate] = useState(todayKarachi);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    fetchInvoices(workspaceId).then(data => {
      if (active) setResult({ key: reload, ...data });
    }).catch((err: unknown) => {
      if (active) setResult({ key: reload, invoices: [], receivableMinor: 0, payableMinor: 0, error: getApiErrorMessage(err) });
    });
    return () => { active = false; };
  }, [workspaceId, reload]);
  const current = result?.key === reload ? result : undefined;
  const start = (invoice?: Invoice) => {
    setSelected(invoice);
    setMode(invoice ? "payment" : "new");
    setCounterparty(""); setNumber(""); setAmount(""); setError(undefined);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(undefined);
    try {
      if (mode === "new") await createInvoice({ workspaceId, direction, counterparty, number,
        category, issuedDate, dueDate, amount });
      else if (selected) await recordPayment(selected.id, workspaceId, amount, paymentDate);
      setMode(null);
      setReload(v => v + 1);
      onChanged();
      notify(mode === "new" ? "Invoice created." : "Payment recorded.");
    } catch (err) { setError(getApiErrorMessage(err)); }
    finally { setBusy(false); }
  };
  const reverse = async (invoice: Invoice, paymentId: string) => {
    if (!window.confirm("Reverse this payment and remove its linked cash-flow entry?")) return;
    setBusy(true); setError(undefined);
    try { await reversePayment(invoice.id, paymentId, workspaceId); setReload(v => v + 1); onChanged(); notify("Payment reversed."); }
    catch (err) { setError(getApiErrorMessage(err)); }
    finally { setBusy(false); }
  };
  return <Card>
    <CardHeader title="Invoices and payments" description="Track customer receivables and supplier payables."
      action={<Button onClick={() => start()} disabled={busy}><Plus className="h-4 w-4" /> New invoice</Button>} />
    <div className="space-y-4 px-5 pb-5 pt-4">
      {current && !current.error && <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-emerald-50 p-3 text-sm">Outstanding receivables
          <p className="font-semibold">{formatPkr(current.receivableMinor)}</p></div>
        <div className="rounded-xl bg-amber-50 p-3 text-sm">Outstanding payables
          <p className="font-semibold">{formatPkr(current.payableMinor)}</p></div>
      </div>}
      {mode && <form onSubmit={e => void submit(e)} className="space-y-3 rounded-xl border border-slate-200 p-4">
        <h3 className="font-semibold">{mode === "new" ? "Create invoice" : "Record payment · " + selected?.number}</h3>
        {mode === "new" && <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Type<select value={direction} onChange={e => setDirection(e.target.value as Invoice["direction"])} className={field}>
            <option value="receivable">Customer receivable</option><option value="payable">Supplier payable</option>
          </select></label>
          <label className="text-sm">Customer or supplier<input required maxLength={120} value={counterparty} onChange={e => setCounterparty(e.target.value)} className={field} /></label>
          <label className="text-sm">Invoice number<input required maxLength={60} value={number} onChange={e => setNumber(e.target.value)} className={field} /></label>
          <label className="text-sm">Category<input required maxLength={60} value={category} onChange={e => setCategory(e.target.value)} className={field} /></label>
          <label className="text-sm">Issued date<input required type="date" value={issuedDate} onChange={e => setIssuedDate(e.target.value)} className={field} /></label>
          <label className="text-sm">Due date<input required type="date" min={issuedDate} value={dueDate} onChange={e => setDueDate(e.target.value)} className={field} /></label>
        </div>}
        <label className="block text-sm">{mode === "new" ? "Invoice amount (PKR)" : "Payment amount (PKR)"}
          <input required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} className={field} /></label>
        {mode === "payment" && <label className="block text-sm">Payment date
          <input required type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} className={field} /></label>}
        {mode === "payment" && <p className="text-xs text-slate-500">Recording a payment also adds an income or expense transaction.</p>}
        <div className="flex gap-2"><Button type="submit" disabled={busy}>Save</Button>
          <Button variant="secondary" disabled={busy} onClick={() => setMode(null)}>Cancel</Button></div>
      </form>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {!current ? <p className="text-sm text-slate-500">Loading invoices…</p> : current.error
        ? <p role="alert" className="text-sm text-rose-700">{current.error}</p>
        : current.invoices.length ? <div className="divide-y divide-slate-100">
          {current.invoices.map(invoice => <div key={invoice.id} className="space-y-2 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="font-semibold text-slate-900">{invoice.counterparty} · {invoice.number}</p>
                <p className="text-xs text-slate-500">{invoice.direction} · Due {invoice.dueDate}</p></div>
              <Badge tone={invoice.status === "overdue" ? "rose" : invoice.status === "paid" ? "emerald" : "amber"}>{invoice.status}</Badge>
            </div>
            <p className="text-sm">Paid {formatPkr(invoice.paidMinor)} of {formatPkr(invoice.totalMinor)} · Remaining {formatPkr(invoice.remainingMinor)}</p>
            {invoice.remainingMinor > 0 && <Button size="sm" variant="secondary" disabled={busy} onClick={() => start(invoice)}>Record payment</Button>}
            {invoice.payments.map(payment => <div key={payment.id} className="flex items-center gap-3 text-xs text-slate-500">
              {payment.date} · {formatPkr(payment.amountMinor)}
              <button type="button" disabled={busy} onClick={() => void reverse(invoice, payment.id)} className="text-rose-700 underline">Reverse</button>
            </div>)}
          </div>)}
        </div> : <p className="text-sm text-slate-500">No invoices recorded yet.</p>}
    </div>
  </Card>;
}
