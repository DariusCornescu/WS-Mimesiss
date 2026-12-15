import type { UpcomingEvent } from '@/lib/events'

/** The payment page lists whatever tickets are currently on sale. */
export const TICKETS_HREF = '/payment'

/**
 * Editions loaded from the database carry no buy button of their own. While
 * payments are on, the edition that is currently `active` gets one, so the home
 * page reaches a ticket in one tap. Events that already have an action (PATH)
 * keep theirs.
 */
export function withTicketActions(events: UpcomingEvent[], paymentsEnabled: boolean): UpcomingEvent[] {
  if (!paymentsEnabled) return events
  return events.map(event => event.action || event.status !== 'active'
    ? event
    : { ...event, action: { href: TICKETS_HREF, label: 'Cumpără bilet' } })
}
