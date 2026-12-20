import type { LucideIcon } from "lucide-react";
import {
  Bot,
  Building2,
  ChartPie,
  FileSpreadsheet,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/components/shared/Badge";

interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
  tag: string;
  tone: BadgeTone;
}

const FEATURES: Feature[] = [
  {
    icon: FileSpreadsheet,
    title: "CSV & PDF statement imports",
    description:
      "Bring statements from your bank or wallet. Review every row, catch possible duplicates before they land, and confirm before anything is saved.",
    tag: "Live now",
    tone: "sky",
  },
  {
    icon: Wallet,
    title: "Budgets that speak PKR",
    description:
      "Set monthly limits for groceries, transport, bills and more. Progress turns amber as a category gets close and rose when it reaches the limit.",
    tag: "Live now",
    tone: "amber",
  },
  {
    icon: ChartPie,
    title: "Numbers you can trace",
    description:
      "Recorded income, expenses, balance, savings rate and category breakdowns are computed by the backend from whole-paisa amounts — so totals always reconcile.",
    tag: "Live now",
    tone: "emerald",
  },
  {
    icon: Bot,
    title: "An agent, not a chatbot",
    description:
      "Ask in English, Urdu or Roman Urdu. The assistant runs read-only money tools against your data and shows the steps behind every answer.",
    tag: "Live now",
    tone: "violet",
  },
  {
    icon: Building2,
    title: "Personal and business, side by side",
    description:
      "Keep household spending and your shop or freelance work in separate workspaces, each with its own transactions, backend-calculated totals and reports.",
    tag: "Live now",
    tone: "emerald",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    description:
      "No bank connections, credentials or card numbers. Signed-in transactions stay in your own workspace, and workspace views use recorded data.",
    tag: "Live now",
    tone: "emerald",
  },
];

/** Six-card product capability grid. Status tags reflect the honest roadmap. */
export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            What FinSathi does
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            One calm place for every rupee.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Designed around how money works in Pakistan — PKR-first, statement-friendly, and honest
            about what is live today.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article
                key={feature.title}
                className="group flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/10">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <Badge tone={feature.tone}>{feature.tag}</Badge>
                </div>
                <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-900">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
