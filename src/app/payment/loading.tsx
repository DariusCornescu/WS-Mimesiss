// Mirrors the purchase step: steps, heading, ticket cards and the summary bar,
// so the page does not jump when the real content arrives.
export default function PaymentLoading() {
  return (
    <div
      role="status"
      aria-label="Se încarcă opțiunile de plată..."
      className="mx-auto max-w-2xl space-y-6 px-4 pb-8 pt-6 sm:px-6 sm:py-10"
    >
      <div className="animate-pulse space-y-6 motion-reduce:animate-none">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-muted" />
          <div className="h-7 w-64 max-w-full rounded bg-muted" />
          <div className="h-4 w-80 max-w-full rounded bg-muted/70" />
        </div>

        <div className="grid grid-cols-3 gap-2" aria-hidden="true">
          <div className="h-1 rounded-full bg-muted" />
          <div className="h-1 rounded-full bg-muted" />
          <div className="h-1 rounded-full bg-muted" />
        </div>

        <div className="grid gap-3">
          {[0, 1].map(card => (
            <div key={card} className="flex gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
              <div className="mt-0.5 h-5 w-5 flex-none rounded-full bg-muted" />
              <div className="flex-1 space-y-3">
                <div className="flex items-baseline justify-between gap-4">
                  <div className="h-5 w-40 rounded bg-muted" />
                  <div className="h-5 w-16 rounded bg-muted" />
                </div>
                <div className="h-4 w-3/4 rounded bg-muted/70" />
                <div className="h-3 w-1/2 rounded bg-muted/60" />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
          <div className="h-4 w-28 rounded bg-muted" />
          <div className="h-12 w-40 rounded-lg bg-muted" />
        </div>
      </div>

      <span className="sr-only">Se încarcă opțiunile de plată...</span>
    </div>
  )
}
