export const TICKETS_PER_PAGE = 20

export interface SearchableTicket {
  ticketNumber: number
  ticketTitle: string
  category?: string | null
  ownerName: string
  ownerEmail?: string | null
}

/** Lower case without diacritics, so "stefan" finds "Ștefan". */
function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * Every word of the query has to match the ticket number, title, category,
 * or the owner's name or email. "#0042", "0042" and "42" all find ticket 42.
 */
export function matchesTicket(ticket: SearchableTicket, query: string): boolean {
  const words = fold(query).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = fold([ticket.ticketTitle, ticket.category ?? '', ticket.ownerName, ticket.ownerEmail ?? ''].join(' '))
  return words.every(word => {
    const digits = word.replace(/^#/, '')
    if (/^\d+$/.test(digits) && Number(digits) === ticket.ticketNumber) return true
    return haystack.includes(word)
  })
}

export interface TicketPage<T> {
  items: T[]
  /** 1-based, clamped to the pages that exist. */
  page: number
  pages: number
  /** Tickets matching the query, across every page. */
  matched: number
}

export function pageTickets<T extends SearchableTicket>(
  tickets: T[],
  query: string,
  requestedPage: number,
  perPage = TICKETS_PER_PAGE,
): TicketPage<T> {
  const matched = query.trim() ? tickets.filter(ticket => matchesTicket(ticket, query)) : tickets
  const pages = Math.max(1, Math.ceil(matched.length / perPage))
  const page = Number.isFinite(requestedPage) ? Math.min(Math.max(1, Math.trunc(requestedPage)), pages) : 1
  return { items: matched.slice((page - 1) * perPage, page * perPage), page, pages, matched: matched.length }
}
