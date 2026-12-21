export default function ProjectWorkspaceLoading() {
  return (
    <div className="flex flex-1 flex-col min-h-[calc(100vh-4rem)] animate-pulse">
      <div className="bg-surface border-b border-border px-4 sm:px-7 pt-5 pb-3 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-surface-muted" />
            <div className="space-y-2">
              <div className="h-5 w-48 rounded bg-surface-muted" />
              <div className="h-3.5 w-64 rounded bg-surface-muted/80" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-28 rounded-xl bg-surface-muted" />
            <div className="h-9 w-24 rounded-xl bg-surface-muted" />
          </div>
        </div>
        <div className="flex gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-7 w-20 rounded-lg bg-surface-muted" />
          ))}
        </div>
      </div>

      <div className="flex-1 p-4 sm:p-6">
        <div className="h-[460px] rounded-2xl border border-border bg-surface" />
      </div>
    </div>
  );
}
