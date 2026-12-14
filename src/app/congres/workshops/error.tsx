'use client'

export default function WorkshopsError({
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="rounded-lg border border-destructive/30 bg-card p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-foreground">Nu am putut încărca atelierele</h1>
        <p role="alert" className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
          A apărut o problemă temporară. Te rugăm să încerci din nou peste câteva momente.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-accent/50 bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Încearcă din nou
        </button>
      </div>
    </div>
  )
}
