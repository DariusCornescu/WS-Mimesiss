'use client'

import { useMemo, useState } from 'react'
import { FaSearch, FaTimes } from 'react-icons/fa'
import DeletePaymentButton from '@/app/admin/payments/DeletePaymentButton'

// Enhanced payment interface with user details
interface PaymentWithUser {
  _id: string
  clerkId: string
  stripeSessionId: string
  stripePaymentIntentId?: string
  amount: number
  currency: string
  ticketId: string
  ticketType: string
  status: 'pending' | 'completed' | 'failed' | 'refunded'
  createdAt: Date
  updatedAt: Date
  user?: {
    firstName: string
    lastName: string
    email: string
  }
}

interface PaymentsListProps {
  payments: PaymentWithUser[]
  ticketCounts: Record<string, number>
}

// Stripe-backed payments are refunded in Stripe, never deleted here; the
// delete route refuses them, so only manual payments offer the button.
function isManualPayment(payment: PaymentWithUser): boolean {
  const intent = payment.stripePaymentIntentId
  const session = payment.stripeSessionId
  return !(intent && !intent.startsWith('manual_')) && !(session && !session.startsWith('manual_'))
}

function StripePaymentNote() {
  return (
    <span className="text-xs text-muted-foreground" title="Plățile Stripe se rambursează din Stripe și nu pot fi șterse.">
      Rambursare din Stripe
    </span>
  )
}

// Helper functions
function formatCurrency(amount: number, currency: string = 'RON'): string {
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: currency,
  }).format(amount / 100)
}

function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat('ro-RO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(date))
}

const paymentStatus = {
  completed: { label: 'Finalizată', className: 'border-secondary/30 bg-secondary/10 text-secondary' },
  pending: { label: 'În așteptare', className: 'border-accent/30 bg-accent/10 text-accent' },
  failed: { label: 'Eșuată', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
  refunded: { label: 'Rambursată', className: 'border-border bg-muted text-muted-foreground' },
} satisfies Record<PaymentWithUser['status'], { label: string; className: string }>

function PaymentBadges({ payment, ticketCount }: { payment: PaymentWithUser; ticketCount?: number }) {
  const status = paymentStatus[payment.status]

  return (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-accent">
        {payment.ticketType || 'Tip necunoscut'}
      </span>
      <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${status.className}`}>
        {status.label}
      </span>
      {ticketCount != null && (
        <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {ticketCount} bilet{ticketCount !== 1 ? 'e' : ''}
        </span>
      )}
    </div>
  )
}


export default function PaymentsList({ payments, ticketCounts }: PaymentsListProps) {
  const [searchTerm, setSearchTerm] = useState('')

  // Filter payments based on search term
  const filteredPayments = useMemo(() => {
    if (!searchTerm.trim()) return payments

    const lowerSearch = searchTerm.toLowerCase()

    return payments.filter((payment) => {
      const userName = payment.user
        ? `${payment.user.firstName} ${payment.user.lastName}`.toLowerCase()
        : ''
      const userEmail = payment.user?.email?.toLowerCase() || ''
      const ticketType = payment.ticketType?.toLowerCase() || ''
      const amount = formatCurrency(payment.amount, payment.currency).toLowerCase()
      const stripeId = payment.stripePaymentIntentId?.toLowerCase() || ''
      const status = paymentStatus[payment.status].label.toLowerCase()

      return (
        userName.includes(lowerSearch) ||
        userEmail.includes(lowerSearch) ||
        ticketType.includes(lowerSearch) ||
        status.includes(lowerSearch) ||
        amount.includes(lowerSearch) ||
        stripeId.includes(lowerSearch)
      )
    })
  }, [payments, searchTerm])

  const resultLabel = `${filteredPayments.length} ${filteredPayments.length === 1 ? 'plată' : 'plăți'}`

  return (
    <section aria-label="Lista plăților">
      <div className="border-b border-border/70 bg-muted/35 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xl">
            <label htmlFor="payment-search" className="sr-only">Caută în plăți</label>
            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="payment-search"
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder="Participant, email, bilet sau sumă"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="field pl-11 pr-12"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="btn-icon absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                aria-label="Șterge căutarea"
              >
                <FaTimes aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="text-sm font-medium text-muted-foreground" aria-live="polite">{resultLabel}</p>
        </div>
      </div>

      {filteredPayments.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="font-medium text-foreground">
            {searchTerm ? 'Nicio plată nu corespunde căutării.' : 'Nu există plăți înregistrate.'}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {searchTerm ? 'Încearcă un nume, un email sau un tip de bilet diferit.' : 'Plățile vor apărea aici după înregistrare.'}
          </p>
        </div>
      ) : (
        <>
          <ul className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 md:hidden">
            {filteredPayments.map((payment) => {
              const userName = payment.user
                ? `${payment.user.firstName} ${payment.user.lastName}`.trim() || 'Participant necunoscut'
                : 'Participant necunoscut'

              return (
                <li key={payment._id} className="flex flex-col rounded-xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{userName}</p>
                      <p className="mt-1 break-all text-sm text-muted-foreground">{payment.user?.email || payment.clerkId}</p>
                    </div>
                    <p className="shrink-0 text-base font-bold text-foreground">{formatCurrency(payment.amount, payment.currency)}</p>
                  </div>

                  <div className="mt-4">
                    <PaymentBadges payment={payment} ticketCount={ticketCounts[payment._id]} />
                  </div>

                  <dl className="mt-4 grid gap-3 border-t border-border pt-4">
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Data</dt>
                      <dd className="mt-1 text-sm text-foreground">{formatDate(payment.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">ID Stripe</dt>
                      <dd className="mt-1 break-all font-mono text-xs text-muted-foreground">{payment.stripePaymentIntentId || 'Nedisponibil'}</dd>
                    </div>
                  </dl>

                  <div className="mt-auto flex justify-end pt-3">
                    {isManualPayment(payment) ? <DeletePaymentButton paymentId={payment._id} userName={userName} /> : <StripePaymentNote />}
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-border/70">
              <thead className="bg-muted/45">
                <tr>
                  {[
                    { label: 'Participant', className: '' },
                    { label: 'Bilet și status', className: '' },
                    { label: 'Sumă', className: '' },
                    { label: 'Data', className: '' },
                    { label: 'ID Stripe', className: 'hidden xl:table-cell' },
                    { label: 'Acțiuni', className: 'text-right' },
                  ].map(({ label, className }) => (
                    <th key={label} scope="col" className={`px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground ${className}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 bg-card/45">
                {filteredPayments.map((payment) => {
                  const userName = payment.user
                    ? `${payment.user.firstName} ${payment.user.lastName}`.trim() || 'Participant necunoscut'
                    : 'Participant necunoscut'

                  return (
                    <tr key={payment._id} className="transition-colors hover:bg-muted/30">
                      <td className="px-4 py-4 align-top">
                        <p className="text-sm font-semibold text-foreground">{userName}</p>
                        <p className="mt-1 max-w-64 break-all text-xs text-muted-foreground">{payment.user?.email || payment.clerkId}</p>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <PaymentBadges payment={payment} ticketCount={ticketCounts[payment._id]} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm font-semibold text-foreground">{formatCurrency(payment.amount, payment.currency)}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-sm text-muted-foreground">{formatDate(payment.createdAt)}</td>
                      <td className="hidden px-4 py-4 xl:table-cell">
                        <p className="max-w-40 truncate font-mono text-xs text-muted-foreground" title={payment.stripePaymentIntentId || undefined}>
                          {payment.stripePaymentIntentId || 'Nedisponibil'}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-right">
                        {isManualPayment(payment) ? <DeletePaymentButton paymentId={payment._id} userName={userName} /> : <StripePaymentNote />}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
