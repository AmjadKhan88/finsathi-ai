"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, ChevronDown, LogOut, Menu, Settings, Wallet } from "lucide-react";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { useSession } from "@/context/session-context";
import { currentMonthKarachi } from "@/lib/date";
import { navItems } from "@/lib/navigation";
import { fetchBudgets, type BudgetProgress } from "@/services/analytics.service";

function Popover({ label, trigger, children, onOpen }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); button.current?.focus(); }
    };
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", pointer); document.removeEventListener("keydown", key); };
  }, [open]);
  return <div ref={root} className="relative">
    <button ref={button} type="button" aria-label={label} aria-expanded={open} onClick={() => { if (!open) onOpen?.(); setOpen(v => !v); }}
      className="inline-flex h-10 items-center justify-center rounded-xl text-navy-800 transition-colors hover:bg-slate-100">{trigger}</button>
    {open && <div className="absolute right-0 top-12 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
      {children(() => setOpen(false))}
    </div>}
  </div>;
}

function Notifications() {
  const { activeWorkspace, status } = useSession();
  const [result, setResult] = useState<{ workspaceId: string; budgets?: BudgetProgress[]; error?: boolean }>();
  const [refresh, setRefresh] = useState(0);
  const workspaceId = activeWorkspace?.id;
  useEffect(() => {
    if (status !== "authenticated" || !workspaceId) return;
    let active = true;
    fetchBudgets(workspaceId, currentMonthKarachi()).then(data => {
      if (active) setResult({ workspaceId, budgets: data.budgets });
    }).catch(() => { if (active) setResult({ workspaceId, error: true }); });
    return () => { active = false; };
  }, [workspaceId, status, refresh]);
  const current = result?.workspaceId === workspaceId ? result : undefined;
  const alerts = current?.budgets?.filter(b => b.status !== "normal") ?? [];
  return <Popover label="Notifications" onOpen={() => setRefresh(v => v + 1)} trigger={<span className="relative px-3">
    <Bell className="h-[19px] w-[19px]" />
    {alerts.length > 0 && <span className="absolute right-2 top-0 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />}
  </span>}>
    {close => <div>
      <div className="border-b border-slate-100 px-3 pb-3 pt-2"><h2 className="font-semibold text-navy-950">Notifications</h2>
        <p className="text-xs text-slate-500">Current workspace budget alerts</p></div>
      {!workspaceId ? <p className="p-3 text-sm text-slate-500">Sign in to see alerts.</p>
        : current?.error ? <p className="p-3 text-sm text-slate-500">Budget alerts are unavailable.</p>
        : !current ? <p className="p-3 text-sm text-slate-500">Loading alerts…</p>
        : alerts.length === 0 ? <p className="p-3 text-sm text-slate-500">No budget alerts this month.</p>
        : <ul className="max-h-64 overflow-y-auto">{alerts.map(b => <li key={b.id} className="flex gap-2 px-3 py-2 text-sm">
          <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span>{b.category} · {b.usedPct}% used</span></li>)}</ul>}
      {workspaceId && <Link href="/budgets" onClick={close} className="block rounded-lg px-3 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50">View budgets</Link>}
    </div>}
  </Popover>;
}

function ProfileMenu() {
  const { user, status, logout } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (status !== "authenticated" || !user) return <Link href="/login" className="rounded-xl bg-navy-900 px-3 py-2 text-sm font-semibold text-white">Sign in</Link>;
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
  const signOut = async () => { setBusy(true); await logout(); router.replace("/login"); setBusy(false); };
  return <Popover label="User profile" trigger={<span className="flex items-center gap-1 px-1">
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-xs font-bold text-white">{initials}</span>
    <ChevronDown className="hidden h-4 w-4 text-slate-500 sm:block" />
  </span>}>
    {close => <div>
      <div className="border-b border-slate-100 px-3 pb-3 pt-2"><p className="font-semibold text-navy-950">{user.name}</p>
        <p className="break-all text-xs text-slate-500">{user.email}</p></div>
      <Link href="/settings" onClick={close} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
        <Settings className="h-4 w-4" /> Account settings</Link>
      <button type="button" disabled={busy} onClick={() => void signOut()}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-700 hover:bg-rose-50">
        <LogOut className="h-4 w-4" /> {busy ? "Signing out…" : "Sign out"}</button>
    </div>}
  </Popover>;
}

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const pathname = usePathname();
  const current = navItems.find(item => pathname === item.href || pathname.startsWith(item.href + "/"));
  return <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
    <div className="flex h-[72px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8 xl:px-10">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" onClick={onOpenMobileNav} aria-label="Open navigation menu" aria-haspopup="dialog"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-navy-900 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
        <div className="hidden min-w-0 items-center gap-2 text-sm sm:flex">
          <span className="text-slate-500">Workspace</span><span className="text-slate-300">/</span>
          <span className="truncate font-semibold text-navy-950">{current?.label ?? "Overview"}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <WorkspaceSwitcher />
        <span className="hidden h-7 w-px bg-slate-200 sm:block" />
        <Notifications />
        <ProfileMenu />
      </div>
    </div>
  </header>;
}
