'use server'

import { auth } from '@clerk/nextjs/server'
import { Ticket as TicketType } from '@/types/models'
import { Payment, Ticket } from '@/models'
import connectDB from '@/lib/mongodb'
import { ticketsTaken, remainingStock } from '@/lib/ticket-stock'
import { holdsWorkshopTicket } from '@/lib/registration'

/**
 * Public read for the payment-page selectors: only enabled tickets, only the
 * fields the UI needs. The admin CRUD lives in admin/tickets/actions.ts
 * behind requireRole('admin') — do not import it from public components.
 */
export async function getPublicTickets(): Promise<TicketType[]> {
  await connectDB()

  const tickets = await Ticket.find({ enabled: true })
    .select('title description price features type enabled category maxQuantity workshopAccess extraWorkshops')
    .lean()

  // Convert to plain objects to ensure serializability. The stock figures
  // stay server-side; buyers only learn whether a ticket is sold out.
  const plain = JSON.parse(JSON.stringify(tickets)) as TicketType[]

  // A read never releases holds: anyone can call it, and releasing cancels
  // payments at Stripe. Stale holds are left out of the count instead, and
  // reserving a ticket releases them (see reservePayment).
  const taken = await ticketsTaken(plain.map(ticket => String(ticket._id)), undefined, { activeHoldsOnly: true })

  const { userId } = await auth()

  // Add-ons are sold only next to a workshop ticket. The server enforces this
  // again when the payment is reserved; here it only shapes the button.
  let canBuyAddOns = false
  if (userId && plain.some(ticket => (ticket.extraWorkshops ?? 0) > 0)) {
    canBuyAddOns = await holdsWorkshopTicket(userId)
  }

  // Congress tickets sell once per type (see purchasePolicy), so the visitor
  // sees which ones they already hold instead of a purchase that will fail.
  const congressTypes = plain.filter(ticket => ticket.category !== 'ball').map(ticket => ticket.type)
  const ownedTypes = new Set<string>()
  if (userId && congressTypes.length > 0) {
    const owned = await Payment.find({ clerkId: userId, status: 'completed', ticketType: { $in: congressTypes } }).select('ticketType').lean()
    for (const payment of owned) if (payment.ticketType) ownedTypes.add(payment.ticketType)
  }

  return plain.map(({ maxQuantity, ...ticket }) => ({
    ...ticket,
    soldOut: remainingStock(maxQuantity, taken.get(String(ticket._id)) ?? 0) === 0,
    requiresBaseTicket: (ticket.extraWorkshops ?? 0) > 0 && !canBuyAddOns,
    owned: ticket.category !== 'ball' && ownedTypes.has(ticket.type),
  }))
}
