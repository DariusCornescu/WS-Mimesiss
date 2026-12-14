import { describe, expect, it } from 'vitest'
import type { UpcomingEvent } from '@/lib/events'
import { TICKETS_HREF, withTicketActions } from '@/lib/event-actions'

const event = (overrides: Partial<UpcomingEvent>): UpcomingEvent => ({
  id: 'e1',
  title: 'MIMESISS 2026',
  projectTitle: 'MIMESISS',
  summary: '',
  href: '/congres',
  coverPositionX: 50,
  coverPositionY: 50,
  status: 'active',
  ...overrides,
})

describe('withTicketActions', () => {
  it('adds a buy button to the active edition while payments are on', () => {
    const [result] = withTicketActions([event({})], true)
    expect(result.action).toEqual({ href: TICKETS_HREF, label: 'Cumpără bilet' })
  })

  it('leaves events untouched while payments are off', () => {
    const events = [event({})]
    expect(withTicketActions(events, false)).toBe(events)
  })

  it('does not sell tickets for editions that are only announced', () => {
    const [result] = withTicketActions([event({ status: 'upcoming' })], true)
    expect(result.action).toBeUndefined()
  })

  it('keeps an action an event already carries', () => {
    const own = { href: '/proiecte/path/inscrieri', label: 'Cumpără bilet' }
    const [result] = withTicketActions([event({ action: own })], true)
    expect(result.action).toBe(own)
  })
})
