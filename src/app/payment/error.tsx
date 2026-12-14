'use client'

import Link from 'next/link'

export default function PaymentError({
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="rounded-lg border border-destructive/30 bg-card p-8 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          ASMM · Plată securizată
        </p>
        <h1 className="text-2xl font-bold text-foreground">
          Nu am putut încărca pagina de plată
        </h1>
        <p role="alert" className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
          A apărut o problemă temporară la încărcarea opțiunilor de plată. Te rugăm să încerci din nou.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-accent/50 bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Încearcă din nou
          </button>
          <Link
            href="/dashboard"
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Înapoi la contul meu
          </Link>
        </div>
      </div>
    </div>
  )
}
