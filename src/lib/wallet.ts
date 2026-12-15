/**
 * Pure helpers for the attendee wallet: turn issued tickets and the personal
 * attendance code into passes the account pages render. No React and no
 * database access here, so the rules can be unit tested.
 */
import { workshopsLabel, type TicketEntries } from '@/lib/ticket-entries'

export type PassStatus = 'valid' | 'used' | 'cancelled'

export interface WalletPass {
  id: string
  kind: 'ticket' | 'attendance'
  /** Short event name shown on the coloured strip. */
  eventLabel: string
  title: string
  holder: string
  /** Zero-padded ticket number; null for the attendance code. */
  number: string | null
  status: PassStatus
  /** Secondary line, e.g. the workshops the ticket covers. */
  detail: string | null
  /** Path the QR encodes, resolved against the current origin. */
  qrPath: string
  actionLabel: string
}

export interface IssuedTicketForPass {
  _id: unknown
  ticketNumber: number
  ticketTitle: string
  category: 'workshop' | 'ball'
  status: 'active' | 'used' | 'cancelled'
}

export function passStatus(status: IssuedTicketForPass['status']): PassStatus {
  if (status === 'cancelled') return 'cancelled'
  return status === 'used' ? 'used' : 'valid'
}

export function ticketNumberLabel(ticketNumber: number): string {
  return String(ticketNumber).padStart(4, '0')
}

/** Name printed on the pass: full name when known, otherwise the email. */
export function holderName(user: { firstName?: string | null; lastName?: string | null; email?: string | null }): string {
  const name = [user.firstName, user.lastName].map(part => part?.trim()).filter(Boolean).join(' ')
  return name || user.email || 'Titular'
}

function ticketDetail(entries: TicketEntries | undefined): string | null {
  if (!entries) return null
  const covered = workshopsLabel(entries)
  if (!covered) return null
  return entries.used > 0 ? `${covered} · intrări rămase: ${entries.remaining} din ${entries.allowed}` : covered
}

export function ticketPass(
  ticket: IssuedTicketForPass,
  options: { holder: string; eventLabel: string; entries?: TicketEntries },
): WalletPass {
  const id = String(ticket._id)
  return {
    id,
    kind: 'ticket',
    eventLabel: options.eventLabel,
    title: ticket.ticketTitle,
    holder: options.holder,
    number: ticketNumberLabel(ticket.ticketNumber),
    status: passStatus(ticket.status),
    detail: ticketDetail(options.entries),
    // The scanner validates IssuedTicket ids, never payment ids.
    qrPath: `/ticket/${encodeURIComponent(id)}`,
    actionLabel: 'Arată la intrare',
  }
}

export function attendancePass(clerkId: string, holder: string, use: 'workshops' | 'entry' = 'workshops'): WalletPass {
  // The same personal code serves both: staff who scan it see the
  // participant's registrations and payments.
  const entry = use === 'entry'
  return {
    id: `attendance-${clerkId}`,
    kind: 'attendance',
    eventLabel: entry ? 'Cod de intrare' : 'Prezență la workshopuri',
    title: entry ? 'Codul tău personal' : 'Codul tău de prezență',
    holder,
    number: null,
    status: 'valid',
    detail: entry
      ? 'Plata ta a fost înregistrată de organizatori. La intrare îți confirmă plata scanând acest cod.'
      : 'Îl arăți la fiecare workshop la care ești înscris.',
    qrPath: `/qr/${encodeURIComponent(clerkId)}`,
    actionLabel: entry ? 'Arată la intrare' : 'Arată la workshop',
  }
}

/**
 * The personal QR opens the staff attendance page, which lists the
 * participant's registrations and payments. It is offered to someone with a
 * registration, and as the entry code to someone whose payment has no ticket
 * QR (recorded by the organisers). Ticket holders enter with the ticket's own QR.
 */
export function attendanceStatus(state: { registration: boolean; liveTicket: boolean; payment: boolean }): 'registered' | 'payment' | 'ticket' | 'none' {
  if (state.registration) return 'registered'
  if (state.liveTicket) return 'ticket'
  return state.payment ? 'payment' : 'none'
}

/** Which personal pass, if any, goes in the wallet for an attendance status. */
export function personalPass(status: ReturnType<typeof attendanceStatus>, clerkId: string, holder: string): WalletPass | null {
  if (status === 'registered') return attendancePass(clerkId, holder)
  if (status === 'payment') return attendancePass(clerkId, holder, 'entry')
  return null
}

/**
 * Door order: valid tickets first (the current event mode's category ahead),
 * then the attendance code, then used tickets. Cancelled passes are not part
 * of the stack; callers list them separately.
 */
export function orderPasses(passes: WalletPass[], preferBall: boolean, categoryOf: (pass: WalletPass) => 'workshop' | 'ball' | null = () => null): WalletPass[] {
  const rank = (pass: WalletPass) => {
    if (pass.kind === 'attendance') return 2
    if (pass.status === 'used') return 3
    const category = categoryOf(pass)
    if (category === null) return 0
    return (category === 'ball') === preferBall ? 0 : 1
  }
  return passes
    .filter(pass => pass.status !== 'cancelled')
    .map((pass, index) => ({ pass, index }))
    .sort((a, b) => rank(a.pass) - rank(b.pass) || a.index - b.index)
    .map(({ pass }) => pass)
}

export const EVENT_LABELS: Record<IssuedTicketForPass['category'], string> = {
  ball: 'Balul bobocilor',
  workshop: 'Congres MIMESISS',
}
