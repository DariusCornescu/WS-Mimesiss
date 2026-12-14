import Link from 'next/link'
import { FaCheck, FaClock, FaExclamation, FaTimes } from 'react-icons/fa'

type PaymentResultVariant = 'success' | 'pending' | 'cancelled' | 'unverified'

interface PaymentResultAction {
  href: string
  label: string
  variant?: 'primary' | 'secondary'
}

interface PaymentResultProps {
  variant: PaymentResultVariant
  title: string
  description: string
  detail?: React.ReactNode
  /** Issued ticket numbers, already formatted (e.g. "0042"). */
  ticketNumbers?: string[]
  actions: PaymentResultAction[]
  extraAction?: React.ReactNode
}

// The icon carries the outcome, so each state keeps its own shape and token.
const resultConfig = {
  success: {
    label: 'Plată confirmată',
    icon: FaCheck,
    iconClassName: 'bg-success text-success-foreground',
    role: 'status' as const,
  },
  pending: {
    label: 'Verificare în curs',
    icon: FaClock,
    iconClassName: 'bg-warning text-warning-foreground',
    role: 'status' as const,
  },
  cancelled: {
    label: 'Plată oprită',
    icon: FaTimes,
    iconClassName: 'bg-destructive text-destructive-foreground',
    role: 'alert' as const,
  },
  unverified: {
    label: 'Plată neconfirmată',
    icon: FaExclamation,
    iconClassName: 'bg-destructive text-destructive-foreground',
    role: 'alert' as const,
  },
}

export default function PaymentResult({
  variant,
  title,
  description,
  detail,
  ticketNumbers = [],
  actions,
  extraAction,
}: PaymentResultProps) {
  const config = resultConfig[variant]
  const Icon = config.icon

  return (
    <section
      role={config.role}
      aria-labelledby="payment-result-title"
      data-state={variant}
      className="rounded-xl border border-border bg-card p-5 sm:p-8"
    >
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-full ${config.iconClassName}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium text-muted-foreground">{config.label}</p>
      </div>

      <h2 id="payment-result-title" className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">
        {title}
      </h2>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        {description}
      </p>

      {ticketNumbers.length > 0 && (
        <div className="mt-6">
          <p id="payment-result-tickets" className="text-sm font-medium text-foreground">
            {ticketNumbers.length === 1 ? 'Numărul biletului' : 'Numerele biletelor'}
          </p>
          <ul aria-labelledby="payment-result-tickets" className="mt-2 flex flex-wrap gap-2">
            {ticketNumbers.map(number => (
              <li
                key={number}
                className="rounded-lg border border-border bg-background px-3 py-2 font-mono text-lg font-semibold tabular-nums text-foreground"
              >
                #{number}
              </li>
            ))}
          </ul>
        </div>
      )}

      {detail && (
        <p className="mt-6 border-t border-border pt-4 text-sm leading-relaxed text-muted-foreground">
          {detail}
        </p>
      )}

      <div className="mt-6 grid gap-3">
        {extraAction}
        {actions.map((action) => (
          <Link
            key={`${action.href}-${action.label}`}
            href={action.href}
            className={`${action.variant === 'secondary' ? 'btn-secondary' : 'btn-primary'} w-full text-center`}
          >
            {action.label}
          </Link>
        ))}
      </div>
    </section>
  )
}
