import { describe, expect, it } from 'vitest'
import { choiceLabel, dateBlock, filterFeed, seatLabel, seatState, type FeedItem } from '@/lib/workshop-feed'

const item = (overrides: Partial<FeedItem>): FeedItem => ({
  title: 'Atelier', instructor: 'Dr. Pop', location: 'Aula', wsType: 'workshop',
  maxParticipants: 10, currentParticipants: 0, isRegistered: false, ...overrides,
})

describe('seatState', () => {
  it('is low under 20% left and full at none', () => {
    expect(seatState(7, 10).level).toBe('open')
    expect(seatState(8, 10).level).toBe('open')
    expect(seatState(9, 10).level).toBe('low')
    expect(seatState(10, 10).level).toBe('full')
  })

  it('never reports negative seats when a workshop is over capacity', () => {
    expect(seatState(12, 10)).toMatchObject({ remaining: 0, level: 'full', ratio: 0 })
    expect(seatLabel(seatState(12, 10))).toBe('Complet')
  })

  it('labels the seats left in Romanian', () => {
    expect(seatLabel(seatState(9, 10))).toBe('1 din 10 loc liber')
    expect(seatLabel(seatState(2, 10))).toBe('8 din 10 locuri libere')
  })
})

describe('filterFeed', () => {
  const items = [
    item({ title: 'Sutură', wsType: 'workshop', currentParticipants: 10 }),
    item({ title: 'Ecografie', wsType: 'workshop', isRegistered: true, instructor: 'Dr. Ionescu' }),
    item({ title: 'Deschidere', wsType: 'conferinta', maxParticipants: 0 }),
  ]

  it('filters by type, free seats and own registrations', () => {
    expect(filterFeed(items, 'workshop', '').map(i => i.title)).toEqual(['Sutură', 'Ecografie'])
    expect(filterFeed(items, 'conferinta', '').map(i => i.title)).toEqual(['Deschidere'])
    expect(filterFeed(items, 'available', '').map(i => i.title)).toEqual(['Ecografie', 'Deschidere'])
    expect(filterFeed(items, 'mine', '').map(i => i.title)).toEqual(['Ecografie'])
  })

  it('searches title and instructor without minding diacritics or case', () => {
    expect(filterFeed(items, 'all', 'SUTURA').map(i => i.title)).toEqual(['Sutură'])
    expect(filterFeed(items, 'all', 'ionescu').map(i => i.title)).toEqual(['Ecografie'])
  })
})

describe('dateBlock and choiceLabel', () => {
  it('uses Bucharest time for the day', () => {
    expect(dateBlock('2026-12-03T22:30:00Z')).toMatchObject({ day: '4' })
    expect(dateBlock(null)).toBeNull()
    expect(dateBlock('not a date')).toBeNull()
  })

  it('counts chosen workshops', () => {
    expect(choiceLabel(2, 3)).toBe('2 din 3 workshopuri alese')
  })
})
