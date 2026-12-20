import { Badge } from "@/components/shared/Badge";

const STEPS = [
  {
    number: "01",
    milestone: "Live · M3",
    title: "Record your money story",
    text: "Add income and expenses by hand in PKR and paisa, with categories, dates, descriptions and search. Importing CSV or PDF statements is planned for M4–M6.",
  },
  {
    number: "02",
    milestone: "Planned · M4",
    title: "Plan with budgets",
    text: "Give each category a monthly limit. FinSathi will track progress and warn you before a limit is crossed.",
  },
  {
    number: "03",
    milestone: "Live · M3",
    title: "See the whole picture",
    text: "Recorded income, expenses, net balance, savings rate, monthly cash flow and category mix are all computed by the backend.",
  },
  {
    number: "04",
    milestone: "Planned · M5",
    title: "Ask in your own words",
    text: "From “Where did I spend the most?” to Urdu questions, with the tools used shown beside every answer.",
  },
];

/** Four-step explanation of the product workflow and what is live today. */
export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 border-y border-slate-200/70 bg-slate-50 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
              How it works
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              From record to insight in four steps.
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-slate-600">
            No magic numbers and no black boxes. Each step is built to be predictable, reviewable
            and honest about what is live.
          </p>
        </div>

        <ol className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-sm shadow-emerald-600/20">
                  {step.number}
                </span>
                <Badge tone="slate">{step.milestone}</Badge>
              </div>
              <h3 className="mt-5 text-base font-semibold tracking-tight text-slate-900">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
