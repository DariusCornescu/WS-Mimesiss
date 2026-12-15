import { escapeCsvCell } from '@/lib/csv'
import { normalizePhone } from '@/lib/registration-profile'

export interface RosterPerson {
  clerkId: string
  email?: string | null
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  userType?: string | null
  institution?: string | null
  studyUnit?: string | null
  studyYear?: number | null
  city?: string | null
}

export interface RosterParticipant extends RosterPerson {
  /** ISO time the workshop was chosen. */
  chosenAt: string | null
}

export interface RosterWorkshop {
  slug: string
  number: number | null
  title: string
  /** "Vineri, 4 decembrie", or null while the workshop has no day. */
  dayLabel: string | null
  time: string | null
  location: string | null
  /** Null until the workshop is published for choosing. */
  seats: number | null
  participants: RosterParticipant[]
}

export interface RosterLogRow {
  userId: string
  workshopTitle: string
  action: 'registered' | 'cancelled' | 'removed' | 'workshop_deleted'
  by: 'participant' | 'admin' | 'backfill'
  at: Date | string
}

const stampFormat = new Intl.DateTimeFormat('ro-RO', {
  timeZone: 'Europe/Bucharest',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
})

/** "30.11.2026, 21:45:52" in Romanian time; empty for a missing value. */
export function rosterStamp(value: Date | string | null | undefined): string {
  return value ? stampFormat.format(new Date(value)) : ''
}

export function rosterName(person: RosterPerson): string {
  return [person.lastName, person.firstName].filter(Boolean).join(' ') || person.email || `(cont șters: ${person.clerkId})`
}

/** A normalised number ("+40722…") is not a formula, so it skips the guard that would prefix it with '. */
function phoneCell(value: string | null | undefined): string {
  const phone = normalizePhone(value)
  return phone ? `"${phone}"` : escapeCsvCell(value)
}

function personCells(person: RosterPerson | undefined, clerkId: string): string[] {
  return [
    escapeCsvCell(person?.lastName),
    escapeCsvCell(person?.firstName),
    escapeCsvCell(person?.email ?? `(cont șters: ${clerkId})`),
    phoneCell(person?.phone),
  ]
}

function toCsv(headers: string[], rows: string[][]): string {
  return [headers.map(escapeCsvCell).join(','), ...rows.map(row => row.join(','))].join('\r\n')
}

/** One row per chosen workshop, in programme order, then in the order people chose. */
export function buildRosterCsv(workshops: RosterWorkshop[]): string {
  const rows = workshops.flatMap(workshop => workshop.participants.map(participant => [
    escapeCsvCell(workshop.number == null ? '' : `WS ${workshop.number}`),
    escapeCsvCell(workshop.title),
    escapeCsvCell(workshop.dayLabel),
    escapeCsvCell(workshop.time),
    escapeCsvCell(workshop.location),
    ...personCells(participant, participant.clerkId),
    escapeCsvCell(participant.userType),
    escapeCsvCell(participant.institution),
    escapeCsvCell(participant.studyUnit),
    escapeCsvCell(participant.studyYear == null ? '' : String(participant.studyYear)),
    escapeCsvCell(participant.city),
    escapeCsvCell(rosterStamp(participant.chosenAt)),
  ]))
  return toCsv([
    'WS', 'Workshop', 'Zi', 'Interval', 'Loc', 'Nume', 'Prenume', 'Email', 'Telefon',
    'Tip participant', 'Instituție', 'Facultate / specializare', 'An', 'Oraș', 'Ales la',
  ], rows)
}

const ACTION_LABELS: Record<RosterLogRow['action'], string> = {
  registered: 'Înscris',
  cancelled: 'A renunțat',
  removed: 'Scos de un administrator',
  workshop_deleted: 'Workshop șters',
}

const BY_LABELS: Record<RosterLogRow['by'], string> = {
  participant: 'Participant',
  admin: 'Administrator',
  backfill: 'Copiat din înscrierile existente',
}

/** The whole history, oldest first: every registration and every removal. */
export function buildRegistrationLogCsv(rows: RosterLogRow[], people: RosterPerson[]): string {
  const byId = new Map(people.map(person => [person.clerkId, person]))
  return toCsv(
    ['Data', 'Acțiune', 'Făcut de', 'Workshop', 'Nume', 'Prenume', 'Email', 'Telefon'],
    rows.map(row => [
      escapeCsvCell(rosterStamp(row.at)),
      escapeCsvCell(ACTION_LABELS[row.action]),
      escapeCsvCell(BY_LABELS[row.by]),
      escapeCsvCell(row.workshopTitle || '(workshop șters)'),
      ...personCells(byId.get(row.userId), row.userId),
    ]),
  )
}
