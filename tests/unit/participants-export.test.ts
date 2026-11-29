import { describe, expect, it } from 'vitest'
import { buildParticipantsCsv } from '@/lib/participants-export'

const users = [
  { clerkId: 'u1', email: 'ana@example.com', firstName: 'Ana', lastName: 'Popescu', phone: '+40700000001', studyYear: 3 },
  { clerkId: 'u2', email: 'bogdan@example.com', firstName: 'Bogdan', lastName: 'Ionescu' },
]

describe('buildParticipantsCsv', () => {
  it('writes one row per holder, sorted by surname, with contact details', () => {
    const csv = buildParticipantsCsv(
      [
        { clerkId: 'u1', ticketNumber: 7, ticketTitle: 'PATH' },
        { clerkId: 'u2', ticketNumber: 3, ticketTitle: 'PATH' },
        { clerkId: 'u1', ticketNumber: 2, ticketTitle: 'Bal' },
      ],
      users,
      new Map([['u1', ['Sutură', 'ECG']]]),
    )
    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('"Telefon"')
    expect(lines[1]).toMatch(/^"Ionescu","Bogdan","bogdan@example.com","",/)
    expect(lines[2]).toContain('"+40700000001"')
    expect(lines[2]).toContain('"Bal; PATH","2","#2 #7","Sutură; ECG"')
    expect(lines[2]).toContain('"3"')
  })

  it('keeps tickets whose owner is missing and neutralises formulas', () => {
    const csv = buildParticipantsCsv(
      [{ clerkId: 'gone', ticketNumber: 1, ticketTitle: '=HYPERLINK("x")' }],
      [],
    )
    expect(csv).toContain('(cont șters: gone)')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })
})
