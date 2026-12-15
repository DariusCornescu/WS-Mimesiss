import type { ClientSession } from 'mongoose'
import { Payment } from '@/models'
import { PaymentAttempt } from '@/models/PaymentAttempt'

// An open checkout holds its tickets. After this long without activity the
// hold may be released for another buyer, once Stripe confirms the payment
// can no longer succeed.
export const STALE_HOLD_MS = 30 * 60 * 1000

/**
 * Matches checkouts idle for longer than STALE_HOLD_MS. Activity is the last
 * time the buyer was handed the checkout; older rows without that field fall
 * back to when they were created.
 */
export function staleHoldFilter(now = Date.now()) {
  const cutoff = new Date(now - STALE_HOLD_MS)
  return { $or: [{ lastActiveAt: { $lt: cutoff } }, { lastActiveAt: { $exists: false }, createdAt: { $lt: cutoff } }] }
}

/**
 * How many units of each ticket are no longer for sale: paid ones plus those
 * held by a checkout that is still open. Derived from the payment records
 * rather than kept as a counter, so refunds, manual payments and cancelled
 * checkouts are reflected without any bookkeeping of their own.
 * Callers must `await connectDB()` first.
 *
 * `activeHoldsOnly` leaves out stale holds. A public listing uses it, so a
 * ticket held only by abandoned checkouts still shows as buyable; reserving
 * it releases those holds first.
 */
export async function ticketsTaken(ticketIds: string[], session?: ClientSession, { activeHoldsOnly = false } = {}): Promise<Map<string, number>> {
  const taken = new Map<string, number>(ticketIds.map(id => [id, 0]))
  if (ticketIds.length === 0) return taken
  const sum = [{ $group: { _id: '$ticketId', units: { $sum: { $ifNull: ['$quantity', 1] } } } }]
  const paid = Payment.aggregate<{ _id: string; units: number }>([{ $match: { ticketId: { $in: ticketIds }, status: 'completed' } }, ...sum])
  const active = activeHoldsOnly ? { $nor: [staleHoldFilter()] } : {}
  const held = PaymentAttempt.aggregate<{ _id: string; units: number }>([{ $match: { ticketId: { $in: ticketIds }, status: 'pending', ...active } }, ...sum])
  // An add-on bought together with a ticket is one held unit of the add-on.
  const heldAddOns = PaymentAttempt.aggregate<{ _id: string; units: number }>([
    { $match: { addOnTicketId: { $in: ticketIds }, status: 'pending', ...active } },
    { $group: { _id: '$addOnTicketId', units: { $sum: 1 } } },
  ])
  if (session) { paid.session(session); held.session(session); heldAddOns.session(session) }
  // Sequential when bound to a transaction session; parallel otherwise.
  const rows = session
    ? [...await paid, ...await held, ...await heldAddOns]
    : (await Promise.all([paid, held, heldAddOns])).flat()
  for (const row of rows) taken.set(row._id, (taken.get(row._id) ?? 0) + row.units)
  return taken
}

/** Units left for a ticket; null when its stock is unlimited. */
export function remainingStock(maxQuantity: number | null | undefined, taken: number): number | null {
  return typeof maxQuantity === 'number' ? Math.max(0, maxQuantity - taken) : null
}
