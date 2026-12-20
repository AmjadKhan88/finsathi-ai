import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Languages, ShieldCheck, Wallet } from "lucide-react";
import { Badge } from "@/components/shared/Badge";
import { Logo } from "@/components/shared/Logo";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

const highlights = [
  {
    icon: ShieldCheck,
    title: "Your data stays yours",
    text: "No bank logins, card numbers or account credentials are ever requested. Statement imports are user-initiated.",
  },
  {
    icon: Wallet,
    title: "PKR-first by design",
    text: "Amounts are stored in paisa and every financial total is calculated by the backend — never guessed in the browser.",
  },
  {
    icon: Languages,
    title: "English, Urdu or Roman Urdu",
    text: "Ask questions the way you already speak. The assistant is being designed to answer in your language.",
  },
];

/**
 * Split-screen layout for the login and register pages: product story on the
 * left, focused form on the right. Collapses to a single column on mobile.
 */
export function AuthShell({ eyebrow, title, description, children, footer }: AuthShellProps) {
  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      {/* Story panel (desktop only) */}
      <aside className="relative hidden overflow-hidden bg-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.045)_1px,transparent_1px)] bg-[size:44px_44px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 top-8 h-96 w-96 rounded-full bg-emerald-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-teal-400/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative">
          <Logo variant="light" />
        </div>

        <div className="relative my-10 max-w-lg">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-300">
            Your Money. Your Intelligence. Your Control.
          </p>
          <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
            Money clarity, built for how Pakistan actually spends.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300">
            FinSathi AI is a personal finance companion for individuals and small business owners:
            record income and expenses in PKR today, with monthly budgets, statement imports and an
            explainable assistant on the roadmap.
          </p>

          <ul className="mt-8 space-y-5">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex gap-3.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-300 ring-1 ring-inset ring-white/10">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-slate-400">{item.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="relative max-w-lg rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              A glimpse of the assistant
            </p>
            <Badge tone="amber" className="bg-amber-400/10 text-amber-200 ring-amber-300/20">
              Planned · Milestone 5
            </Badge>
          </div>
          <p className="mt-3 rounded-2xl rounded-tl-md bg-white/10 px-3.5 py-2.5 text-sm text-slate-100">
            &ldquo;Where did my money go in December?&rdquo;
          </p>
          <p className="mt-2 rounded-2xl rounded-tr-md bg-emerald-500/15 px-3.5 py-2.5 text-sm leading-relaxed text-emerald-50 ring-1 ring-inset ring-emerald-400/20">
            Rent &amp; bills took the largest share of your spending, followed by groceries. Every
            figure comes from your saved transactions — with the calculation shown.
          </p>
          <p className="mt-3 text-[11px] text-slate-400">
            Illustration only. The AI agent is not live yet.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <main id="main-content" className="flex flex-col px-5 py-6 sm:px-8 lg:px-12 xl:px-16">
        <div className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <Logo />
          </div>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
              {eyebrow}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{description}</p>

            <div className="mt-7">{children}</div>
            {footer ? <div className="mt-6">{footer}</div> : null}
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          Recorded figures only · Not bank-verified · Not financial advice
        </p>
      </main>
    </div>
  );
}
