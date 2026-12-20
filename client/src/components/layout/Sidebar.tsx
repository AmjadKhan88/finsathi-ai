"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, UserRound, X } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { useSession } from "@/context/session-context";
import { navItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const { activeWorkspace, status } = useSession();
  return <div className="flex h-full flex-col bg-navy-950 text-white">
    <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-white/10 px-5">
      <Logo href="/dashboard" variant="light" showTagline />
      {onClose && <button type="button" onClick={onClose} aria-label="Close navigation"
        className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><X className="h-5 w-5" /></button>}
    </div>
    <nav aria-label="Primary" className="flex-1 space-y-1 overflow-y-auto px-3 py-6">
      <p className="px-3 pb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
      {navItems.map(item => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        return <Link key={item.href} href={item.href} onClick={onClose}
          aria-current={active ? "page" : undefined}
          className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors",
            active ? "bg-teal-400/15 text-teal-100" : "text-slate-300 hover:bg-white/8 hover:text-white")}>
          {active && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-teal-400" />}
          <Icon className={cn("h-[19px] w-[19px] shrink-0", active ? "text-teal-300" : "text-slate-400 group-hover:text-white")} />
          <span className="truncate">{item.label}</span>
        </Link>;
      })}
    </nav>
    <div className="border-t border-white/10 p-4">
      {status === "authenticated" && activeWorkspace ? <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
        <span className="rounded-lg bg-teal-400/15 p-2 text-teal-300">
          {activeWorkspace.type === "business" ? <Building2 className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
        </span>
        <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{activeWorkspace.name}</p>
          <p className="text-xs capitalize text-slate-400">{activeWorkspace.type} workspace</p></div>
      </div> : <div className="grid gap-2">
        <Link href="/login" onClick={onClose} className="rounded-xl bg-teal-600 px-4 py-2.5 text-center text-sm font-semibold text-white">Sign in</Link>
        <Link href="/register" onClick={onClose} className="rounded-xl border border-white/15 px-4 py-2.5 text-center text-sm text-white">Create account</Link>
      </div>}
    </div>
  </div>;
}
