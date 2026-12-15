import { describe, expect, it } from 'vitest'
import { matchesTicket, pageTickets } from '@/components/moderator/ticket-list'

const ticket = (n: number, ownerName = 'Ana Popescu', ownerEmail = 'ana@example.com') => ({
  ticketNumber: n,
  ticketTitle: 'Congres MIMESISS',
  category: 'congres',
  ownerName,
  ownerEmail,
})

describe('matchesTicket', () => {
  it('finds a ticket by number in any written form', () => {
    expect(matchesTicket(ticket(42), '42')).toBe(true)
    expect(matchesTicket(ticket(42), '#0042')).toBe(true)
    expect(matchesTicket(ticket(42), '4')).toBe(false)
  })

  it('matches every word against name, email and title, ignoring diacritics', () => {
    expect(matchesTicket(ticket(1, 'Ștefan Ionescu'), 'stefan ion')).toBe(true)
    expect(matchesTicket(ticket(1), 'ana congres')).toBe(true)
    expect(matchesTicket(ticket(1), 'ana maria')).toBe(false)
    expect(matchesTicket(ticket(1), 'example.com')).toBe(true)
  })
})

describe('pageTickets', () => {
  const all = Array.from({ length: 45 }, (_, i) => ticket(i + 1))

  it('splits tickets into pages and clamps the page number', () => {
    expect(pageTickets(all, '', 1, 20)).toMatchObject({ page: 1, pages: 3, matched: 45 })
    expect(pageTickets(all, '', 3, 20).items).toHaveLength(5)
    expect(pageTickets(all, '', 99, 20).page).toBe(3)
    expect(pageTickets(all, '', Number.NaN, 20).page).toBe(1)
    expect(pageTickets([], '', 2, 20)).toMatchObject({ page: 1, pages: 1, matched: 0, items: [] })
  })

  it('pages the search results, not the whole list', () => {
    const result = pageTickets(all, '7', 1, 20)
    expect(result.matched).toBe(1)
    expect(result.items[0].ticketNumber).toBe(7)
  })
})
