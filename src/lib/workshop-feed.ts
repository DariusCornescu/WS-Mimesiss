/** Pure helpers behind the public workshop feed: filters, seats and dates. */

export const FEED_FILTERS = [
  { value: 'all', label: 'Toate' },
  { value: 'workshop', label: 'Workshopuri' },
  { value: 'conferinta', label: 'Conferințe' },
  { value: 'available', label: 'Locuri libere' },
  { value: 'mine', label: 'Ale mele' },
] as const

export type FeedFilter = (typeof FEED_FILTERS)[number]['value']

export interface FeedItem {
  title: string
  instructor?: string
  location?: string
  wsType: 'workshop' | 'conferinta'
  maxParticipants: number
  currentParticipants: number
  isRegistered: boolean
}

/** Lower-case and strip diacritics, so "sutura" finds "Sutură". */
function normalise(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Conferences have no seat cap, so they always count as having room. */
export function hasFreeSeats(item: Pick<FeedItem, 'wsType' | 'maxParticipants' | 'currentParticipants'>) {
  return item.wsType === 'conferinta' || item.maxParticipants - item.currentParticipants > 0
}

export function filterFeed<T extends FeedItem>(items: T[], filter: FeedFilter, query: string): T[] {
  const needle = normalise(query.trim())
  return items.filter(item => {
    if (filter === 'workshop' && item.wsType !== 'workshop') return false
    if (filter === 'conferinta' && item.wsType !== 'conferinta') return false
    if (filter === 'available' && !hasFreeSeats(item)) return false
    if (filter === 'mine' && !item.isRegistered) return false
    if (!needle) return true
    return [item.title, item.instructor, item.location].some(field => field && normalise(field).includes(needle))
  })
}

export type SeatLevel = 'open' | 'low' | 'full'

export interface SeatState {
  remaining: number
  max: number
  level: SeatLevel
  /** Remaining seats as a share of all seats, 0 to 1. */
  ratio: number
}

/** Seats left in a capped workshop. Under 20% left reads as "low". */
export function seatState(currentParticipants: number, maxParticipants: number): SeatState {
  const max = Math.max(0, maxParticipants || 0)
  const remaining = Math.min(max, Math.max(0, max - (currentParticipants || 0)))
  const ratio = max === 0 ? 0 : remaining / max
  const level: SeatLevel = remaining === 0 ? 'full' : ratio < 0.2 ? 'low' : 'open'
  return { remaining, max, level, ratio }
}

export function seatLabel({ remaining, max }: SeatState) {
  if (remaining === 0) return 'Complet'
  return `${remaining} din ${max} ${remaining === 1 ? 'loc liber' : 'locuri libere'}`
}

const ZONE = 'Europe/Bucharest'

/** Day and short month for the card's time block, in Bucharest time. */
export function dateBlock(iso: string | null | undefined): { day: string; month: string; full: string } | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const day = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', timeZone: ZONE }).format(date)
  const month = new Intl.DateTimeFormat('ro-RO', { month: 'short', timeZone: ZONE }).format(date).replace('.', '')
  const full = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONE }).format(date)
  return { day, month, full }
}

/** "2 din 3 workshopuri alese". */
export function choiceLabel(chosen: number, allowed: number) {
  return `${chosen} din ${allowed} ${allowed === 1 ? 'workshop ales' : 'workshopuri alese'}`
}
