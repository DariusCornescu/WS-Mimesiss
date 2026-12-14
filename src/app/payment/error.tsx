'use client'

import Link from 'next/link'

export default function PaymentError({
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 text-center sm:p-8">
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
            className="btn-primary w-full sm:w-auto"
          >
            Încearcă din nou
          </button>
          <Link
            href="/dashboard"
            className="btn-secondary w-full sm:w-auto"
          >
            Înapoi la contul meu
          </Link>
        </div>
      </div>
    </div>
  )
}
