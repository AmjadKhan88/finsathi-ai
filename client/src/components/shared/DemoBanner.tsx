import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { DEMO_NOTICE } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

interface DemoBannerProps {
  title?: string;
  children?: ReactNode;
  tone?: "amber" | "sky";
  className?: string;
}

/**
 * Honest notice shown wherever fictional preview data or a not-yet-built
 * feature appears. Keeps the UI from implying real data or fake connectivity.
 */
export function DemoBanner({
  title = "Preview: figures below are fictional sample data",
  children = DEMO_NOTICE,
  tone = "amber",
  className,
}: DemoBannerProps) {
  const isAmber = tone === "amber";

  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm",
        isAmber
          ? "border-amber-200/80 bg-amber-50/80 text-amber-950"
          : "border-sky-200/80 bg-sky-50/80 text-sky-950",
        className,
      )}
    >
      <Info
        className={cn("mt-0.5 h-4 w-4 shrink-0", isAmber ? "text-amber-600" : "text-sky-600")}
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-0.5 text-[13px] leading-relaxed opacity-85">{children}</div> : null}
      </div>
    </div>
  );
}
