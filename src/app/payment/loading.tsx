export default function PaymentLoading() {
  return (
    <div
      role="status"
      aria-label="Se încarcă opțiunile de plată..."
      className="max-w-4xl mx-auto px-4 py-10 space-y-6"
    >
      <div className="animate-pulse space-y-3">
        <div className="h-3 w-36 rounded bg-muted" />
        <div className="h-8 w-72 rounded bg-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-muted/70" />
      </div>

      <div className="grid gap-5">
        <div className="animate-pulse rounded-lg border border-border bg-card p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div className="h-6 w-48 rounded bg-muted" />
            <div className="h-8 w-28 rounded bg-muted" />
          </div>
          <div className="h-4 w-3/4 rounded bg-muted/70" />
          <div className="space-y-2 pt-2">
            <div className="h-3 w-2/3 rounded bg-muted/60" />
            <div className="h-3 w-1/2 rounded bg-muted/60" />
          </div>
          <div className="h-12 w-full rounded-lg bg-muted" />
        </div>

        <div className="animate-pulse rounded-lg border border-border bg-card p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div className="h-6 w-44 rounded bg-muted" />
            <div className="h-8 w-28 rounded bg-muted" />
          </div>
          <div className="h-4 w-2/3 rounded bg-muted/70" />
          <div className="space-y-2 pt-2">
            <div className="h-3 w-3/5 rounded bg-muted/60" />
            <div className="h-3 w-2/5 rounded bg-muted/60" />
          </div>
          <div className="h-12 w-full rounded-lg bg-muted" />
        </div>
      </div>

      <span className="sr-only">Se încarcă opțiunile de plată...</span>
    </div>
  )
}
