import { Badge, type BadgeTone } from "@/components/shared/Badge";
import { roadmap } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  "done" | "next" | "planned",
  { label: string; tone: BadgeTone }
> = {
  done: { label: "Done", tone: "emerald" },
  next: { label: "Next up", tone: "sky" },
  planned: { label: "Planned", tone: "slate" },
};

/** Honest, milestone-by-milestone roadmap. Only completed milestones are marked done. */
export function RoadmapSection() {
  return (
    <section id="roadmap" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Public roadmap
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Built milestone by milestone.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Milestones 1–3 are live: the foundation, secure accounts and workspaces, and real PKR
            transactions with a backend-calculated dashboard. Later milestones stay clearly labelled
            until they ship.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {roadmap.map((item) => {
            const meta = STATUS_META[item.status];
            return (
              <article
                key={item.milestone}
                className={cn(
                  "flex flex-col rounded-2xl border bg-white p-6 shadow-sm",
                  item.status === "done" && "border-emerald-200 bg-emerald-50/40",
                  item.status === "next" && "border-sky-200 bg-sky-50/30",
                  item.status === "planned" && "border-slate-200/80",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-bold tracking-wider text-slate-500">
                    {item.milestone}
                  </span>
                  <Badge tone={meta.tone} dot>
                    {meta.label}
                  </Badge>
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </article>
            );
          })}
        </div>

        <p className="mt-8 text-center text-xs text-slate-500">
          Dashboard and transactions run on your real signed-in data. Budgets, imports, business and
          AI pages in the app are still interactive previews using clearly labelled fictional
          sample data.
        </p>
      </div>
    </section>
  );
}
