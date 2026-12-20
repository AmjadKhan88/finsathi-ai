export function Skeleton({ rows = 3, label = "Loading" }: { rows?: number; label?: string }) {
  return <div role="status" aria-label={label} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
    <span className="sr-only">{label}…</span>
    <div className="skeleton h-5 w-1/3 rounded-lg" />
    {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-4 rounded-lg"
      style={{ width: (i % 2 ? 72 : 92) + "%" }} />)}
  </div>;
}
