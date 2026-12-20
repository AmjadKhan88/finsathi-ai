import { ArrowDownLeft, ArrowUpRight, BarChart3, Wallet } from "lucide-react";

/** An abstract product illustration with no invented financial figures. */
export function HeroDashboardPreview() {
  return <div className="relative mx-auto w-full max-w-lg">
    <div className="absolute -inset-6 -z-10 rounded-full bg-teal-200/40 blur-3xl" aria-hidden="true" />
    <div className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-2xl shadow-navy-900/10">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-navy-950">
          <span className="rounded-lg bg-navy-900 p-2 text-teal-200"><BarChart3 className="h-4 w-4" /></span>
          Workspace overview
        </div>
        <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">FinSathi</span>
      </div>
      <div className="space-y-4 p-5">
        <div className="rounded-2xl bg-gradient-to-br from-navy-950 to-navy-800 p-5 text-white">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-200"><Wallet className="h-4 w-4" /> Recorded balance</div>
          <p className="mt-3 text-2xl font-semibold tracking-tight">Your financial overview</p>
          <svg viewBox="0 0 360 70" className="mt-4 h-16 w-full text-teal-300" aria-hidden="true">
            <path d="M2 59 C35 58 44 40 72 44 S118 54 146 34 S190 38 218 23 S270 30 298 15 S336 14 358 3"
              fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[{ title: "Income", icon: ArrowDownLeft }, { title: "Expenses", icon: ArrowUpRight }].map(({ title, icon: Icon }) =>
            <div key={title} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <Icon className="h-4 w-4 text-teal-700" /><p className="mt-2 text-sm font-semibold text-navy-900">{title}</p>
              <div className="mt-2 h-2 w-2/3 rounded bg-slate-200" aria-hidden="true" />
            </div>)}
        </div>
        <p className="text-xs text-slate-500">Illustration of the workspace layout</p>
      </div>
    </div>
  </div>;
}
