import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Languages,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { HeroDashboardPreview } from "@/components/landing/HeroDashboardPreview";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { RoadmapSection } from "@/components/landing/RoadmapSection";
import { SecuritySection } from "@/components/landing/SecuritySection";
import { buttonClasses } from "@/components/shared/Button";

export default function HomePage() {
  return (
    <>
      <LandingHeader />

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-b from-teal-50/70 via-white to-white">
          <div
            className="bg-grid-slate pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_75%)]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-emerald-200/40 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:px-8 lg:pb-28 lg:pt-20">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-sm">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                Built for Pakistan · PKR-first · English, اردو &amp; Roman Urdu
              </span>

              <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-[3.5rem]">
                Your Money.
                <span className="block">Your Intelligence.</span>
                <span className="block bg-gradient-to-r from-navy-900 via-teal-700 to-teal-500 bg-clip-text text-transparent">
                  Your Control.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                FinSathi AI is an agentic financial assistant for Pakistani individuals and small
                businesses. Record income and expenses in PKR, keep personal and business
                workspaces apart, and see backend-calculated totals, savings rate and category
                breakdowns, budgets, statement imports and an AI financial agent in one workspace.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/register" className={buttonClasses({ size: "lg" })}>
                  Get started free
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className={buttonClasses({ variant: "secondary", size: "lg" })}
                >
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  Sign in
                </Link>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                No bank login required. Your workspace data powers the dashboard.
              </p>

              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-xs font-medium text-slate-600">
                <li className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  No bank credentials
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <Calculator className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Backend-calculated math
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <Languages className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  English · اردو · Roman Urdu
                </li>
              </ul>
            </div>

            <HeroDashboardPreview />
          </div>
        </section>

        <FeaturesSection />
        <HowItWorksSection />
        <SecuritySection />
        <RoadmapSection />

        {/* Final call to action */}
        <section aria-labelledby="cta-heading" className="bg-white pb-20 pt-4 sm:pb-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-800 to-teal-700 px-6 py-12 text-white shadow-xl shadow-navy-900/10 sm:px-12 sm:py-14">
              <div
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:36px_36px]"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl"
                aria-hidden="true"
              />

              <div className="relative flex flex-col items-start gap-8 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-100">
                    Start exploring
                  </p>
                  <h2
                    id="cta-heading"
                    className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl"
                  >
                    Ready to meet your money companion?
                  </h2>
                  <p className="mt-3 text-base leading-relaxed text-emerald-50/90">
                    Create an account to record your first PKR transaction and see
                    backend-calculated income, expenses, net balance and savings rate for your own
                    workspace. Budgets, statement imports and the AI agent are next on the roadmap.
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                  <Link
                    href="/register"
                    className={buttonClasses({ variant: "inverse", size: "lg" })}
                  >
                    Create free account
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    Sign in
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </>
  );
}
