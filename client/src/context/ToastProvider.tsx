"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, X } from "lucide-react";

const ToastContext = createContext<(message: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(""), 4000);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return <ToastContext.Provider value={notify}>{children}
    <div aria-live="polite" className="fixed bottom-4 right-4 z-[80] max-w-[calc(100vw-2rem)]">
      {message && <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-navy-950 shadow-lg">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />{message}
        <button type="button" aria-label="Dismiss notification" onClick={() => setMessage("")}
          className="rounded p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
      </div>}
    </div>
  </ToastContext.Provider>;
}

export function useToast() { return useContext(ToastContext); }
