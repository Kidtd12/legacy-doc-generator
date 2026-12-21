export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-xl bg-surface-muted" />
          <div className="h-4 w-72 rounded-lg bg-surface-muted/80" />
        </div>
        <div className="h-10 w-32 rounded-xl bg-surface-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-border bg-surface p-5 space-y-3"
          >
            <div className="h-3.5 w-24 rounded bg-surface-muted" />
            <div className="h-7 w-16 rounded bg-surface-muted" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 rounded-2xl border border-border bg-surface" />
        <div className="h-72 rounded-2xl border border-border bg-surface" />
      </div>
    </div>
  );
}
