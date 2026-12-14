import { describe, expect, it } from 'vitest'
import { workshopChoiceOpen } from '@/lib/workshop-choice'

const now = Date.parse('2026-11-30T12:00:00Z')
const open = {
  globalRegistrationEnabled: true,
  workshopVisibleToPublic: true,
  registrationStartTime: '2026-11-30T00:00:00Z',
  registrationDeadline: '2026-12-03T00:00:00Z',
}

describe('workshopChoiceOpen', () => {
  it('is open inside the window with published workshops and an active edition', () => {
    expect(workshopChoiceOpen(open, true, now)).toBe(true)
  })

  it('stays closed while workshops are not published', () => {
    expect(workshopChoiceOpen({ ...open, workshopVisibleToPublic: false }, true, now)).toBe(false)
  })

  it('stays closed without an active edition', () => {
    expect(workshopChoiceOpen(open, false, now)).toBe(false)
  })

  it('follows the global switch and the registration window', () => {
    expect(workshopChoiceOpen({ ...open, globalRegistrationEnabled: false }, true, now)).toBe(false)
    expect(workshopChoiceOpen(open, true, Date.parse('2026-11-29T12:00:00Z'))).toBe(false)
    expect(workshopChoiceOpen(open, true, Date.parse('2026-12-04T00:00:00Z'))).toBe(false)
  })
})
