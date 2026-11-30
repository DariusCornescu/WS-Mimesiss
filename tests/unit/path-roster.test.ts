import { describe, expect, it } from 'vitest'
import { buildRegistrationLogCsv, buildRosterCsv, rosterName, rosterStamp, type RosterWorkshop } from '@/lib/path-roster'

const ana = { clerkId: 'u1', email: 'ana@example.com', firstName: 'Ana', lastName: 'Popescu', phone: '+40700000001', institution: 'UMF', studyYear: 3 }

const roster: RosterWorkshop[] = [
  {
    slug: 'a', number: 1, title: 'Primul workshop', dayLabel: 'Vineri, 4 decembrie', time: '09:30–12:00', location: 'UMFCD', seats: 12,
    participants: [
      { ...ana, chosenAt: '2026-11-30T19:45:52.000Z' },
      { clerkId: 'gone', chosenAt: null },
    ],
  },
  { slug: 'b', number: 2, title: 'Fără participanți', dayLabel: null, time: null, location: null, seats: null, participants: [] },
]

describe('rosterStamp', () => {
  it('shows Romanian time and stays empty without a value', () => {
    expect(rosterStamp('2026-11-30T19:45:52.000Z')).toBe('30.11.2026, 21:45:52')
    expect(rosterStamp(null)).toBe('')
  })
})

describe('rosterName', () => {
  it('falls back from the name to the email and then to the account id', () => {
    expect(rosterName(ana)).toBe('Popescu Ana')
    expect(rosterName({ clerkId: 'u2', email: 'b@example.com' })).toBe('b@example.com')
    expect(rosterName({ clerkId: 'gone' })).toBe('(cont șters: gone)')
  })
})

describe('buildRosterCsv', () => {
  it('writes one row per choice with the slot and the contact details', () => {
    const lines = buildRosterCsv(roster).split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('"WS","Workshop","Zi","Interval","Loc","Nume","Prenume","Email","Telefon"')
    expect(lines[1]).toBe('"WS 1","Primul workshop","Vineri, 4 decembrie","09:30–12:00","UMFCD","Popescu","Ana","ana@example.com","+40700000001","","UMF","","3","","30.11.2026, 21:45:52"')
    // A participant whose account is gone still gets a row.
    expect(lines[2]).toContain('"(cont șters: gone)"')
  })
})

describe('buildRegistrationLogCsv', () => {
  it('lists every change in order with readable labels', () => {
    const lines = buildRegistrationLogCsv(
      [
        { userId: 'u1', workshopTitle: 'Primul workshop', action: 'registered', by: 'participant', at: '2026-11-30T19:45:52.000Z' },
        { userId: 'u1', workshopTitle: 'Primul workshop', action: 'cancelled', by: 'participant', at: '2026-11-30T19:50:00.000Z' },
        { userId: 'gone', workshopTitle: '', action: 'workshop_deleted', by: 'admin', at: '2026-11-30T20:00:00.000Z' },
      ],
      [ana],
    ).split('\r\n')
    expect(lines).toHaveLength(4)
    expect(lines[1]).toBe('"30.11.2026, 21:45:52","Înscris","Participant","Primul workshop","Popescu","Ana","ana@example.com","+40700000001"')
    expect(lines[2]).toContain('"A renunțat"')
    expect(lines[3]).toBe('"30.11.2026, 22:00:00","Workshop șters","Administrator","(workshop șters)","","","(cont șters: gone)",""')
  })
})
