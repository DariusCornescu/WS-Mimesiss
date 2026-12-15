import { describe, expect, it } from 'vitest'
import { registrationState, roleLabel, sortByWorkshopDate, userTypeLabel } from '@/lib/dashboard-display'

describe('userTypeLabel', () => {
  it('maps the stored category to its Romanian label', () => {
    expect(userTypeLabel('student')).toBe('Student')
    expect(userTypeLabel('elev')).toBe('Elev')
    expect(userTypeLabel('rezident')).toBe('Rezident')
  })

  it('returns null for a missing or unknown category', () => {
    expect(userTypeLabel(undefined)).toBeNull()
    expect(userTypeLabel('')).toBeNull()
    expect(userTypeLabel('other')).toBeNull()
  })
})

describe('roleLabel', () => {
  it('names moderators as moderators', () => {
    expect(roleLabel('admin')).toBe('Administrator')
    expect(roleLabel('moderator')).toBe('Moderator')
    expect(roleLabel('user')).toBe('Utilizator')
    expect(roleLabel(undefined)).toBe('Utilizator')
  })
})

describe('registrationState', () => {
  const now = new Date('2026-11-20T12:00:00Z')

  it('reports confirmed attendance first', () => {
    expect(registrationState({ attendance: { confirmed: true }, workshop: { status: 'cancelled', date: '2026-11-01' } }, now)).toBe('confirmed')
  })

  it('flags cancelled workshops', () => {
    expect(registrationState({ attendance: { confirmed: false }, workshop: { status: 'cancelled', date: '2026-12-01' } }, now)).toBe('cancelled')
  })

  it('keeps future and same-day workshops as upcoming', () => {
    expect(registrationState({ workshop: { status: 'active', date: '2026-12-01' } }, now)).toBe('upcoming')
    expect(registrationState({ workshop: { status: 'active', date: '2026-11-20T00:00:00Z' } }, now)).toBe('upcoming')
    expect(registrationState({ workshop: { status: 'active', date: null } }, now)).toBe('upcoming')
  })

  it('marks past workshops without attendance as missed', () => {
    expect(registrationState({ attendance: { confirmed: false }, workshop: { status: 'completed', date: '2026-11-10' } }, now)).toBe('missed')
  })
})

describe('sortByWorkshopDate', () => {
  it('orders by date then time, undated last, without mutating', () => {
    const input = [
      { id: 'c', workshop: { date: null } },
      { id: 'b', workshop: { date: '2026-11-21', time: '14:00' } },
      { id: 'a', workshop: { date: '2026-11-21', time: '09:00' } },
      { id: 'z', workshop: { date: '2026-11-19' } },
    ]
    expect(sortByWorkshopDate(input).map((r) => r.id)).toEqual(['z', 'a', 'b', 'c'])
    expect(input[0].id).toBe('c')
  })
})
