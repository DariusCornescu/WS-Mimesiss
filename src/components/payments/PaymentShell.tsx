import Link from 'next/link'

interface PaymentShellProps {
  children: React.ReactNode
  eyebrow?: string
  title: string
  description: string
  /**
   * `split` pairs the flow with a short explainer on large screens.
   * `centered` is a single calm column, used for payment outcomes.
   */
  layout?: 'split' | 'centered'
}

const ASSURANCES = [
  { title: 'Plată securizată', text: 'Datele cardului sunt introduse și procesate direct de Stripe.' },
  { title: 'Biletul ajunge în cont', text: 'După confirmare îl găsești în „Biletele mele”, gata de arătat la intrare.' },
  { title: 'Stare clară', text: 'Vezi imediat dacă plata a fost confirmată sau este încă în verificare.' },
]

const Terms = () => (
  <p className="mt-8 text-sm leading-relaxed text-muted-foreground">
    Condițiile de plată, anulare și rambursare sunt descrise în{' '}
    <Link href="/termeni-si-conditii" className="text-accent underline underline-offset-4">termeni și condiții</Link>, iar
    prelucrarea datelor în{' '}
    <Link href="/politica-de-confidentialitate" className="text-accent underline underline-offset-4">politica de confidențialitate</Link>.
  </p>
)

export default function PaymentShell({
  children,
  eyebrow = 'ASMM · Plată securizată',
  title,
  description,
  layout = 'split',
}: PaymentShellProps) {
  const header = (
    <header className="mb-6 sm:mb-8">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
      <h1 id="payment-shell-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">{description}</p>
    </header>
  )

  if (layout === 'centered') {
    return (
      <div className="bg-background text-foreground">
        <section
          className="mx-auto flex min-h-[calc(100dvh-var(--header-h))] w-full max-w-xl flex-col justify-center px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-8 sm:px-6 sm:py-16"
          aria-labelledby="payment-shell-title"
        >
          {header}
          {children}
          <Terms />
        </section>
      </div>
    )
  }

  return (
    <div className="bg-background text-foreground">
      <div className="mx-auto grid max-w-[1344px] grid-cols-1 items-start gap-10 px-4 pb-8 pt-6 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:px-8 lg:py-16">
        <aside className="hidden pt-2 lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:block" aria-label="Informații despre plată">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Participare ASMM</p>
          <h2 className="mt-4 max-w-md text-4xl font-bold leading-tight tracking-tight">
            Alege biletul. Îl găsești imediat în cont.
          </h2>
          <dl className="mt-10 grid max-w-md gap-6 border-t border-border pt-8">
            {ASSURANCES.map(item => (
              <div key={item.title}>
                <dt className="font-semibold text-foreground">{item.title}</dt>
                <dd className="mt-1 leading-relaxed text-muted-foreground">{item.text}</dd>
              </div>
            ))}
          </dl>
        </aside>

        <section className="min-w-0 lg:border-l lg:border-border lg:pl-16" aria-labelledby="payment-shell-title">
          {header}
          {children}
          <Terms />
        </section>
      </div>
    </div>
  )
}
