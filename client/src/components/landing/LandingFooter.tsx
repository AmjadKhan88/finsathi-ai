import Link from "next/link";
import { Logo } from "@/components/shared/Logo";

const PRODUCT_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#security", label: "Security" },
  { href: "#roadmap", label: "Roadmap" },
];

const footerLinkClasses =
  "text-sm text-slate-400 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 rounded";

/** Dark site footer with product anchors and entry points into the app. */
export function LandingFooter() {
  return (
    <footer className="border-t border-white/10 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="max-w-sm">
            <Logo variant="light" showTagline />
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              An agentic financial assistant for Pakistani individuals and small businesses. Your
              Money. Your Intelligence. Your Control.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              Foundation, accounts &amp; transactions live
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Product
            </h2>
            <ul className="mt-4 space-y-2.5">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className={footerLinkClasses}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Explore
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link href="/dashboard" className={footerLinkClasses}>
                  Dashboard
                </Link>
              </li>
              <li>
                <Link href="/register" className={footerLinkClasses}>
                  Create an account
                </Link>
              </li>
              <li>
                <Link href="/login" className={footerLinkClasses}>
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/settings" className={footerLinkClasses}>
                  System status
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 FinSathi AI. Built milestone by milestone.</p>
          <p>Recorded figures, not bank-verified · Preview pages use sample data · Not financial advice</p>
        </div>
      </div>
    </footer>
  );
}
