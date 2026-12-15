export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Se încarcă datele contului..."
      className="space-y-6"
    >
      <div className="animate-pulse rounded-lg border border-border bg-card p-6 space-y-3">
        <div className="h-3 w-28 rounded bg-muted" />
        <div className="h-7 w-64 rounded bg-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-muted/70" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 animate-pulse rounded-lg border border-border bg-card p-8 space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-muted" />
          <div className="mx-auto h-5 w-48 rounded bg-muted" />
          <div className="mx-auto h-4 w-80 max-w-full rounded bg-muted/70" />
        </div>
        <div className="space-y-4">
          <div className="animate-pulse rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="h-5 w-36 rounded bg-muted" />
            <div className="h-3 w-full rounded bg-muted/70" />
            <div className="h-3 w-5/6 rounded bg-muted/70" />
            <div className="h-3 w-4/6 rounded bg-muted/70" />
          </div>
          <div className="animate-pulse rounded-lg border border-border bg-card p-4 space-y-3">
            <div className="h-5 w-36 rounded bg-muted" />
            <div className="h-3 w-3/4 rounded bg-muted/70" />
            <div className="h-3 w-1/2 rounded bg-muted/70" />
          </div>
        </div>
      </div>

      <div className="animate-pulse rounded-lg border border-border bg-card p-6 space-y-4">
        <div className="h-5 w-36 rounded bg-muted" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="h-10 rounded-md bg-muted" />
          <div className="h-10 rounded-md bg-muted" />
          <div className="h-10 rounded-md bg-muted" />
        </div>
      </div>

      <span className="sr-only">Se încarcă datele contului...</span>
    </div>
  )
}
