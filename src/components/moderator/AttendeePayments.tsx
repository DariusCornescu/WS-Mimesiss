import { isValidObjectId } from 'mongoose'
import { IssuedTicket, Payment, Ticket } from '@/models'
import connectDB from '@/lib/mongodb'
import { ticketNumberLabel } from '@/lib/wallet'

const STATUS_LABEL = { active: 'Valabil', used: 'Folosit', cancelled: 'Anulat' } as const
const STATUS_CLASS = {
  active: 'bg-success/15 text-success',
  used: 'bg-muted text-muted-foreground',
  cancelled: 'bg-destructive/15 text-destructive',
} as const

/**
 * What a participant has paid for, so staff who scan the personal code can
 * confirm entry for a payment recorded by the organisers that has no ticket QR.
 * Staff pages only; callers have already checked the role.
 */
export default async function AttendeePayments({ clerkId }: { clerkId: string }) {
  await connectDB()
  const payments = await Payment.find({ clerkId, status: { $in: ['completed', 'refunded'] } })
    .sort({ createdAt: -1 }).select('_id ticketId ticketType status stripePaymentIntentId').lean()
  if (payments.length === 0) {
    return (
      <section aria-labelledby="attendee-payments" className="space-y-3">
        <h2 id="attendee-payments" className="text-base font-semibold text-foreground">Plăți</h2>
        <p className="rounded-xl border border-border bg-card p-5 text-center text-sm text-muted-foreground">
          Nicio plată înregistrată pentru acest cont.
        </p>
      </section>
    )
  }

  const paymentIds = payments.map(payment => String(payment._id))
  const ticketIds = [...new Set(payments.map(payment => payment.ticketId).filter((id): id is string => !!id && isValidObjectId(id)))]
  const [issued, products] = await Promise.all([
    IssuedTicket.find({ paymentId: { $in: paymentIds } }).select('paymentId ticketNumber status').sort({ ticketNumber: 1 }).lean(),
    Ticket.find({ _id: { $in: ticketIds } }).select('_id title').lean(),
  ])
  const titleById = new Map(products.map(product => [String(product._id), product.title]))
  const issuedByPayment = new Map<string, typeof issued>()
  for (const ticket of issued) {
    const list = issuedByPayment.get(ticket.paymentId) ?? []
    list.push(ticket)
    issuedByPayment.set(ticket.paymentId, list)
  }

  return (
    <section aria-labelledby="attendee-payments" className="space-y-3">
      <h2 id="attendee-payments" className="text-base font-semibold text-foreground">Plăți</h2>
      <ul className="space-y-3">
        {payments.map(payment => {
          const id = String(payment._id)
          const tickets = issuedByPayment.get(id) ?? []
          const refunded = payment.status === 'refunded'
          return (
            <li key={id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{titleById.get(payment.ticketId ?? '') ?? payment.ticketType ?? 'Plată'}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {payment.stripePaymentIntentId ? 'Plată online' : 'Înregistrată de organizatori'}
                  </p>
                </div>
                <span className={`status-chip ${refunded ? STATUS_CLASS.cancelled : 'bg-success/15 text-success'}`}>
                  {refunded ? 'Rambursată' : 'Plătită'}
                </span>
              </div>
              {tickets.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Bilete emise">
                  {tickets.map(ticket => (
                    <li key={String(ticket._id)} className="inline-flex items-center gap-2 text-sm">
                      <span className="font-mono text-muted-foreground">#{ticketNumberLabel(ticket.ticketNumber)}</span>
                      <span className={`status-chip ${STATUS_CLASS[ticket.status]}`}>{STATUS_LABEL[ticket.status]}</span>
                    </li>
                  ))}
                </ul>
              ) : !refunded ? (
                <p className="mt-3 text-sm text-foreground">Fără bilet cu QR: plata de mai sus este dovada de intrare.</p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
