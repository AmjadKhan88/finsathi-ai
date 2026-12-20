import type { LucideIcon } from "lucide-react";
import { Calculator, ListChecks, ShieldCheck } from "lucide-react";

interface Principle {
  icon: LucideIcon;
  title: string;
  text: string;
}

const PRINCIPLES: Principle[] = [
  {
    icon: Calculator,
    title: "The backend owns every calculation",
    text: "The browser formats money; it never invents it. Totals, budgets and insights come from tested server code working in whole integer paisa.",
  },
  {
    icon: ShieldCheck,
    title: "Credentials stay out of the picture",
    text: "There are no bank logins or account aggregators. Imports use statement files you choose, and nothing is saved until you confirm.",
  },
  {
    icon: ListChecks,
    title: "AI that shows its work",
    text: "When the agent arrives in Milestone 5, it will run read-only tools against your data, cite the tool trace, and fail honestly when the AI service is unavailable.",
  },
];

/** Dark trust section explaining the product's non-negotiable privacy rules. */
export function SecuritySection() {
  return (
    <section
      id="security"
      className="relative scroll-mt-20 overflow-hidden bg-slate-950 py-20 text-white sm:py-24"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:44px_44px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-24 top-0 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
            Security &amp; trust
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            Built to be trusted with the numbers that matter.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            A finance tool has to earn its place. FinSathi is built around a few non-negotiable
            rules — and is upfront about what is live today and what is still on the roadmap.
          </p>

          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3.5 text-sm text-emerald-50">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="font-semibold">No bank connections. Ever.</span> FinSathi will never
              ask for your bank username, password, PIN or OTP.
            </p>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-slate-400">
            Build honesty: transactions and the dashboard run on your real signed-in data and are
            recorded, not bank-verified. Pages still in preview are clearly labelled and use
            fictional sample data.
          </p>
        </div>

        <ul className="space-y-4">
          {PRINCIPLES.map((principle) => {
            const Icon = principle.icon;
            return (
              <li
                key={principle.title}
                className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.05] p-5"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300 ring-1 ring-inset ring-emerald-300/20">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-white">{principle.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{principle.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
