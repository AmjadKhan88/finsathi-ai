import type { Route } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface LogoProps {
  /** Where clicking the logo navigates. Defaults to the landing page. */
  href?: Route;
  /** Use `light` on dark backgrounds (e.g. the footer) and `dark` on light ones. */
  variant?: "light" | "dark";
  showTagline?: boolean;
  className?: string;
}

/**
 * FinSathi AI brand mark: a rising-chart glyph in an emerald tile, followed by
 * the wordmark. Kept as a plain component so it works in server and client trees.
 */
export function Logo({ href = "/", variant = "light", showTagline = false, className }: LogoProps) {
  const isLight = variant === "light";

  return (
    <Link
      href={href}
      aria-label="FinSathi AI — home"
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-xl outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2",
        className,
      )}
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-teal-700 shadow-sm ring-1 ring-teal-300/40">
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
          <path
            d="M6 17.5v-4.2M12 17.5V9.8M18 17.5V6.5"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M5.5 9.8 10 6.7l3.6 2.1L19 3.8"
            stroke="#a7f3d0"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              "text-lg font-bold tracking-tight",
              isLight ? "text-white" : "text-slate-900",
            )}
          >
            FinSathi
          </span>
          <span
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
              isLight ? "bg-white/15 text-emerald-100" : "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15",
            )}
          >
            AI
          </span>
        </span>
        {showTagline ? (
          <span
            className={cn(
              "mt-1.5 text-[11px] font-medium tracking-wide",
              isLight ? "text-slate-300" : "text-slate-500",
            )}
          >
            Your money companion
          </span>
        ) : null}
      </span>
    </Link>
  );
}
