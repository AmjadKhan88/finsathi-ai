"use client";

import { RequireAuth } from "@/components/auth/RequireAuth";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/shared/PageHeader";
import { useSession } from "@/context/session-context";
import { FinancialAnalytics } from "./FinancialAnalytics";

export function ReportsView() {
  const { activeWorkspace } = useSession();
  return <AppShell><RequireAuth><div className="space-y-6">
    <PageHeader eyebrow="Analytics" title="Financial reports"
      description="Review monthly cash flow, expense trends and budget insights for the active workspace." />
    {activeWorkspace ? <FinancialAnalytics key={activeWorkspace.id} workspaceId={activeWorkspace.id} /> : <p>No workspace available.</p>}
  </div></RequireAuth></AppShell>;
}
