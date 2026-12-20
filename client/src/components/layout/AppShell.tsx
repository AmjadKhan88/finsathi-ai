"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";

interface AppShellProps {
  children: ReactNode;
}

/**
 * Responsive application chrome: fixed sidebar on desktop, slide-over drawer
 * on smaller screens, sticky top bar, and a quiet footer.
 */
export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  // Store the pathname the drawer was opened for. If navigation changes the
  // pathname (including back/forward), the drawer closes without an effect.
  const [mobileNavPath, setMobileNavPath] = useState<string | null>(null);
  const mobileNavOpen = mobileNavPath !== null && mobileNavPath === pathname;

  const closeMobileNav = (): void => setMobileNavPath(null);
  const openMobileNav = (): void => setMobileNavPath(pathname);

  // While open: lock page scroll and close on Escape.
  useEffect(() => {
    if (!mobileNavOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setMobileNavPath(null);
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileNavOpen]);

  return (
    <div data-app-shell className="min-h-screen bg-[#f4f6f9] lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-950 lg:block">
        <Sidebar />
      </aside>

      {/* Mobile navigation drawer */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation"
            tabIndex={-1}
            onClick={closeMobileNav}
            className="absolute inset-0 h-full w-full cursor-default bg-slate-900/50 backdrop-blur-sm"
          />
          <div className="relative flex h-full w-64 max-w-[86vw] flex-col bg-navy-950 shadow-2xl">
            <Sidebar onClose={closeMobileNav} />
          </div>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-col">
        <Topbar onOpenMobileNav={openMobileNav} />

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8 xl:px-10 xl:py-9"
        >
          {children}
        </main>

        <footer className="border-t border-slate-200/80 bg-white/60">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p>
              <span className="font-semibold text-slate-700">FinSathi AI</span> · Your Money. Your
              Intelligence. Your Control.
            </p>
            <p>Recorded figures only · Not bank-verified · Not financial advice</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
