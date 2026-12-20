"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Lock } from "lucide-react";
import { useSession } from "@/context/session-context";

interface RequireAuthProps {
  children: ReactNode;
}

/**
 * Gate for pages backed by real, per-user data (dashboard, transactions).
 *
 * While the session is being restored it shows a quiet loading card. Anonymous
 * visitors are redirected to `/login` and see a short redirect notice instead
 * of an empty or misleading page.
 */
export function RequireAuth({ children }: RequireAuthProps) {
  const { status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "anonymous") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "authenticated") {
    return <>{children}</>;
  }

  const loading = status === "loading";

  return (
    <div className="flex min-h-[55vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-8 text-center shadow-sm">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-600/10">
          {loading ? (
            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Lock className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <p className="text-sm font-semibold text-slate-900">
          {loading ? "Checking your session…" : "Redirecting to sign in…"}
        </p>
        <p className="text-xs leading-relaxed text-slate-500">
          {loading
            ? "Restoring your secure session from the refresh cookie."
            : "Your transactions and dashboard are private to your account."}
        </p>
      </div>
    </div>
  );
}
