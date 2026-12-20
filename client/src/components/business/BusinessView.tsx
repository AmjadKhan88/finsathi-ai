"use client";

import { useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { FinancialAnalytics } from "@/components/analytics/FinancialAnalytics";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/shared/Card";
import { PageHeader } from "@/components/shared/PageHeader";
import { useSession } from "@/context/session-context";
import { InvoicePanel } from "./InvoicePanel";

export function BusinessView() {
  const { activeWorkspace, workspaces, setActiveWorkspaceId } = useSession();
  const business = workspaces.filter(w => w.type === "business");
  return <AppShell><RequireAuth><div className="space-y-6">
    <PageHeader eyebrow="Business workspace" title="Business dashboard"
      description="Track recorded revenue, expenses, cash flow, customer payments and supplier obligations." />
    <label className="block max-w-sm space-y-1 text-sm font-medium">Business workspace
      <select value={activeWorkspace?.type === "business" ? activeWorkspace.id : ""}
        onChange={e => setActiveWorkspaceId(e.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2">
        <option value="" disabled>Select a business workspace</option>
        {business.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
    </label>
    {activeWorkspace?.type === "business" ? <BusinessDashboard key={activeWorkspace.id} workspaceId={activeWorkspace.id} />
      : <Card className="p-6 text-sm text-slate-600">{business.length ? "Select a business workspace to view its dashboard."
        : "Create a business workspace using the plus button in the workspace selector."}</Card>}
  </div></RequireAuth></AppShell>;
}

export function BusinessDashboard({ workspaceId }: { workspaceId: string }) {
  const [revision, setRevision] = useState(0);
  return <div className="space-y-6">
    <FinancialAnalytics workspaceId={workspaceId} revision={revision} />
    <InvoicePanel workspaceId={workspaceId} onChanged={() => setRevision(v => v + 1)} />
  </div>;
}
