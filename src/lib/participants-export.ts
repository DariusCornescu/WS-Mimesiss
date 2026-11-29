import { escapeCsvCell } from '@/lib/csv'
import { normalizePhone } from '@/lib/registration-profile'

export interface ExportTicket {
  clerkId: string
  ticketNumber: number
  ticketTitle: string
}

export interface ExportUser {
  clerkId: string
  email: string
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  userType?: string | null
  institution?: string | null
  studyUnit?: string | null
  studyYear?: number | null
  city?: string | null
}

const HEADERS = [
  'Nume', 'Prenume', 'Email', 'Telefon', 'Tip participant', 'Instituție', 'Facultate / specializare',
  'An', 'Oraș', 'Bilete', 'Nr. bilete', 'Numere bilete', 'Workshopuri înscrise',
]

const PHONE_COLUMN = HEADERS.indexOf('Telefon')

/** A normalised number ("+40722…") is not a formula, so skip the guard that would prefix it with '. */
function phoneCell(value: string | null | undefined): string {
  const phone = normalizePhone(value)
  return phone ? `"${phone}"` : escapeCsvCell(value)
}

/**
 * One CSV row per ticket holder (not per ticket), sorted by name. Tickets whose
 * owner no longer exists in the database still get a row so nobody is lost.
 */
export function buildParticipantsCsv(
  tickets: ExportTicket[],
  users: ExportUser[],
  workshopsByUser: Map<string, string[]> = new Map(),
): string {
  const usersById = new Map(users.map(user => [user.clerkId, user]))
  const ticketsByOwner = new Map<string, ExportTicket[]>()
  for (const ticket of tickets) {
    const owned = ticketsByOwner.get(ticket.clerkId) ?? []
    owned.push(ticket)
    ticketsByOwner.set(ticket.clerkId, owned)
  }

  const rows = [...ticketsByOwner.entries()].map(([clerkId, owned]) => {
    const user = usersById.get(clerkId)
    const sorted = [...owned].sort((a, b) => a.ticketNumber - b.ticketNumber)
    const titles = [...new Set(sorted.map(ticket => ticket.ticketTitle))]
    return {
      sortKey: `${user?.lastName ?? ''} ${user?.firstName ?? ''} ${user?.email ?? clerkId}`.toLocaleLowerCase('ro'),
      cells: [
        user?.lastName,
        user?.firstName,
        user?.email ?? `(cont șters: ${clerkId})`,
        user?.phone,
        user?.userType,
        user?.institution,
        user?.studyUnit,
        user?.studyYear == null ? '' : String(user.studyYear),
        user?.city,
        titles.join('; '),
        String(owned.length),
        sorted.map(ticket => `#${ticket.ticketNumber}`).join(' '),
        (workshopsByUser.get(clerkId) ?? []).join('; '),
      ].map((cell, index) => (index === PHONE_COLUMN ? phoneCell(cell) : escapeCsvCell(cell))),
    }
  })

  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'ro'))
  return [HEADERS.map(escapeCsvCell).join(','), ...rows.map(row => row.cells.join(','))].join('\r\n')
}
