import { NextRequest, NextResponse } from 'next/server'
import { requireRole, toAuthResponse } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, User } from '@/models'
import type { IUser } from '@/models'
import { entriesForTickets } from '@/lib/ticket-entitlements'
import { ticketEntries, workshopsLabel } from '@/lib/ticket-entries'
import { limitRequests, requestErrorResponse } from '@/lib/request-security'

export async function GET(req: NextRequest) {
  try {
    const staff = await requireRole('admin', 'moderator')
    const subject = staff.clerkId || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'staff'
    await limitRequests(subject, 'ticket-lookup', 120, 60)

    // A scanned QR carries the ticket id; a ticket typed in at the door
    // carries its printed number.
    const idParam = req.nextUrl.searchParams.get('id')?.trim() ?? ''
    const numberParam = req.nextUrl.searchParams.get('number')?.trim() ?? ''
    if (idParam) {
      if (!/^[a-fA-F0-9]{24}$/.test(idParam)) {
        return NextResponse.json({ error: 'Invalid ticket id' }, { status: 400 })
      }
    } else if (!/^\d{1,9}$/.test(numberParam) || Number(numberParam) < 1) {
      return NextResponse.json({ error: 'Invalid ticket number' }, { status: 400 })
    }

    await connectDB()

    const ticket = idParam
      ? await IssuedTicket.findById(idParam).lean()
      : await IssuedTicket.findOne({ ticketNumber: Number(numberParam) }).lean()
    if (!ticket) return NextResponse.json({ error: 'Bilet negăsit' }, { status: 404 })

    const owner = await User.findOne({ clerkId: ticket.clerkId }).lean() as IUser | null
    const displayName = owner
      ? owner.firstName && owner.lastName
        ? `${owner.firstName} ${owner.lastName}`
        : owner.email
      : ticket.clerkId

    const entries = (await entriesForTickets([ticket])).get(String(ticket._id)) ?? ticketEntries(ticket, null)

    return NextResponse.json({
      workshops: workshopsLabel(entries),
      entries: { allowed: entries.allowed, used: entries.used, remaining: entries.remaining, extraWorkshops: entries.extraWorkshops },
      ticketId: (ticket._id as { toString(): string }).toString(),
      ticketNumber: ticket.ticketNumber,
      ticketTitle: ticket.ticketTitle,
      status: ticket.status,
      category: ticket.category,
      ...(ticket.usedAt ? { usedAt: ticket.usedAt } : {}),
      owner: {
        name: displayName,
        email: owner?.email ?? null,
      },
    })
  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) return authResponse
    const rateResponse = requestErrorResponse(error)
    if (rateResponse) return rateResponse

    console.error('Error looking up ticket:', error)
    return NextResponse.json({ error: 'Eroare la căutarea biletului' }, { status: 500 })
  }
}
