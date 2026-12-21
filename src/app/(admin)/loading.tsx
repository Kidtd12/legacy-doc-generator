export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-52 rounded-xl bg-surface-muted" />
        <div className="h-4 w-80 rounded-lg bg-surface-muted/80" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-border bg-surface p-5 space-y-3"
          >
            <div className="h-3.5 w-24 rounded bg-surface-muted" />
            <div className="h-8 w-20 rounded bg-surface-muted" />
          </div>
        ))}
      </div>

      <div className="h-80 rounded-2xl border border-border bg-surface" />
    </div>
  );
}
