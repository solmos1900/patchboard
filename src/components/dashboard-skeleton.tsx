export function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-8 space-y-2">
        <div className="h-4 w-24 animate-pulse rounded bg-teal-100" />
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200/80" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-200/60" />
      </div>

      <div className="mb-5 grid h-13 grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1">
        <div className="animate-pulse rounded-lg bg-slate-200/80" />
        <div className="animate-pulse rounded-lg bg-slate-100" />
        <div className="animate-pulse rounded-lg bg-slate-100" />
      </div>

      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-40 animate-pulse rounded-xl border border-slate-200/80 bg-white/80"
            style={{ animationDelay: `${i * 80}ms` }}
          />
        ))}
      </div>

      <p className="mt-6 text-center text-sm text-slate-500">
        Loading bugs and pull requests…
      </p>
    </div>
  );
}
