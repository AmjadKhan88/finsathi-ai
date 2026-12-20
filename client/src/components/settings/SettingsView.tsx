"use client";

import Link from "next/link";
import { Check, LogIn, RefreshCw, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/shared/Badge";
import { Button, buttonClasses } from "@/components/shared/Button";
import { Card, CardHeader } from "@/components/shared/Card";
import { PageHeader } from "@/components/shared/PageHeader";
import { useSession } from "@/context/session-context";
import { useApiHealth } from "@/hooks/useApiHealth";
import { API_BASE_URL } from "@/lib/api";
import { formatDatabaseStatus, formatKarachiDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRIVACY_POINTS = [
  "Transactions and dashboard figures are saved to your own workspace in MongoDB while you are signed in.",
  "Your access token stays in memory only; the refresh token lives in an HttpOnly cookie scoped to the auth endpoints.",
  "Budgets, business reports and AI responses use the active workspace's recorded data.",
  "No bank credentials, card numbers or account numbers are ever requested.",
];

function formatUptime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  if (whole < 60) return `${whole} second${whole === 1 ? "" : "s"}`;
  if (whole < 3600) return `${Math.floor(whole / 60)}m ${whole % 60}s`;
  return `${Math.floor(whole / 3600)}h ${whole % 60}m`;
}

function ReadOnlyField({ id, label, value }: { id: string; label: string; value: string }) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
      >
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        readOnly
        disabled
        className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 disabled:cursor-not-allowed"
      />
    </div>
  );
}

/** Settings with real session details and a live reading of the backend health endpoint. */
export function SettingsView() {
  const { status: sessionStatus, user, activeWorkspace } = useSession();
  const { status, health, error, refresh } = useApiHealth();
  const signedIn = sessionStatus === "authenticated" && user !== null;

  const statusLabel =
    status === "online" ? "API online" : status === "offline" ? "API offline" : "Checking API…";
  const statusDescription =
    status === "online"
      ? "The FinSathi API answered the health check with a success response."
      : status === "offline"
        ? "The browser could not reach the FinSathi API."
        : "Contacting the FinSathi API…";

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Workspace"
          title="Settings"
          description="Profile, active workspace and live connection details for the FinSathi API."
        />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader
                title="Account & workspace"
                description={
                  signedIn
                    ? "Profile and active workspace for this secure session."
                    : "Sign in to record transactions and view your own dashboard."
                }
                action={
                  <Badge tone={signedIn ? "emerald" : "slate"}>
                    {signedIn ? "Signed in" : "Signed out"}
                  </Badge>
                }
              />
              <div className="px-5 pb-6 pt-5 sm:px-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <ReadOnlyField
                    id="settings-name"
                    label="Full name"
                    value={signedIn ? user.name : "Not signed in"}
                  />
                  <ReadOnlyField
                    id="settings-email"
                    label="Email address"
                    value={signedIn ? user.email : "Not signed in"}
                  />
                  <ReadOnlyField
                    id="settings-workspace"
                    label="Active workspace"
                    value={
                      activeWorkspace
                        ? `${activeWorkspace.name} (${activeWorkspace.type})`
                        : "—"
                    }
                  />
                  <ReadOnlyField id="settings-role" label="Role" value={signedIn ? "Owner" : "—"} />
                </div>
                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-slate-500">
                    {signedIn
                      ? "Your access token is held in memory only and renewed through an HttpOnly refresh cookie. Profile editing is not available yet."
                      : "Sign in or create an account to record transactions in PKR and see your backend-calculated dashboard."}
                  </p>
                  {signedIn ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled
                      title="Profile editing is not available yet"
                      className="shrink-0"
                    >
                      Edit profile
                    </Button>
                  ) : (
                    <Link
                      href="/login"
                      className={buttonClasses({ variant: "primary", size: "sm", className: "shrink-0" })}
                    >
                      <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                      Sign in
                    </Link>
                  )}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Language & region"
                description="How FinSathi speaks to you and keeps track of time."
              />
              <div className="px-5 pb-5 pt-2 sm:px-6">
                <dl className="divide-y divide-slate-100">
                  <div className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div>
                      <dt className="text-sm font-medium text-slate-900">Interface language</dt>
                      <dd className="mt-1 text-sm text-slate-600">
                        English
                        <span className="text-slate-400"> · Urdu UI labels are planned</span>
                      </dd>
                    </div>
                    <Badge tone="amber">Urdu UI · Milestone 9</Badge>
                  </div>
                  <div className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div>
                      <dt className="text-sm font-medium text-slate-900">Currency</dt>
                      <dd className="mt-1 text-sm text-slate-600">
                        PKR — Pakistani Rupee
                        <span className="block text-xs text-slate-400">
                          Amounts are stored as whole paisa (1 PKR = 100 paisa).
                        </span>
                      </dd>
                    </div>
                    <Badge tone="slate">Fixed</Badge>
                  </div>
                  <div className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div>
                      <dt className="text-sm font-medium text-slate-900">Timezone</dt>
                      <dd className="mt-1 text-sm text-slate-600">
                        Asia/Karachi (PKT, UTC+5)
                        <span className="block text-xs text-slate-400">
                          Month boundaries follow Pakistan Standard Time.
                        </span>
                      </dd>
                    </div>
                    <Badge tone="slate">Fixed</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <p id="urdu-toggle-label" className="text-sm font-medium text-slate-900">
                        Urdu interface (right-to-left)
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        Planned for Milestone 9. The assistant will still understand Urdu and Roman
                        Urdu when it arrives in Milestone 5.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={false}
                      aria-labelledby="urdu-toggle-label"
                      disabled
                      title="Urdu interface toggle arrives in Milestone 9"
                      className="relative inline-flex h-6 w-11 shrink-0 cursor-not-allowed items-center rounded-full bg-slate-200 opacity-70"
                    >
                      <span className="inline-block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-sm" />
                    </button>
                  </div>
                </dl>
              </div>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader
                title="System status"
                description="Live from the backend health check."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={refresh}
                    disabled={status === "checking"}
                  >
                    <RefreshCw
                      className={cn("h-3.5 w-3.5", status === "checking" && "animate-spin")}
                      aria-hidden="true"
                    />
                    Check again
                  </Button>
                }
              />
              <div className="px-5 pb-6 pt-4 sm:px-6">
                <div className="flex items-center gap-2.5" aria-live="polite">
                  <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                    {status === "online" ? (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    ) : null}
                    <span
                      className={cn(
                        "relative inline-flex h-2.5 w-2.5 rounded-full",
                        status === "online" && "bg-emerald-500",
                        status === "offline" && "bg-rose-500",
                        status === "checking" && "bg-slate-400",
                      )}
                    />
                  </span>
                  <p className="text-sm font-semibold text-slate-900">{statusLabel}</p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{statusDescription}</p>

                {status === "offline" && error ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700"
                  >
                    {error}
                  </p>
                ) : null}

                <dl className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                  <div className="flex items-start justify-between gap-3 py-2.5">
                    <dt className="shrink-0 text-xs font-medium text-slate-500">API base URL</dt>
                    <dd className="min-w-0 text-right text-xs text-slate-700">
                      <code className="break-all font-mono text-[11px]">{API_BASE_URL}</code>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">Database</dt>
                    <dd className="text-right text-xs font-medium text-slate-800">
                      {health ? formatDatabaseStatus(health.db) : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">Environment</dt>
                    <dd className="text-right text-xs font-medium capitalize text-slate-800">
                      {health?.environment ?? "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">API uptime</dt>
                    <dd className="text-right text-xs font-medium text-slate-800 tabular-nums">
                      {health ? formatUptime(health.uptimeSeconds) : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs font-medium text-slate-500">Last checked</dt>
                    <dd className="text-right text-xs font-medium text-slate-800 tabular-nums">
                      {health ? formatKarachiDateTime(health.timestamp) : "—"}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                  If the database shows &ldquo;Not configured&rdquo;, MONGODB_URI is not set in
                  server/.env. Sign-in, transactions and the dashboard need a connected database.
                </p>
              </div>
            </Card>

            <Card>
              <div className="flex items-center gap-2.5 px-5 pt-5 sm:px-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/10">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-base font-semibold tracking-tight text-slate-900">
                  Data &amp; privacy
                </h2>
              </div>
              <ul className="space-y-3 px-5 pb-6 pt-4 sm:px-6">
                {PRIVACY_POINTS.map((point) => (
                  <li key={point} className="flex gap-2.5 text-sm leading-relaxed text-slate-600">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <p className="px-1 text-xs text-slate-500">
              Curious what is next?{" "}
              <Link
                href="/"
                className="font-semibold text-emerald-700 underline-offset-4 hover:underline"
              >
                See the public roadmap on the home page
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
