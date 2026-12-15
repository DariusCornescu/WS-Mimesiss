import { describe, expect, it } from 'vitest'
import { workshopChoiceOpen } from '@/lib/workshop-choice'

const now = Date.parse('2026-11-30T12:00:00Z')
const open = {
  globalRegistrationEnabled: true,
  registrationStartTime: '2026-11-30T00:00:00Z',
  registrationDeadline: '2026-12-03T00:00:00Z',
}

describe('workshopChoiceOpen', () => {
  it('is open inside the registration window', () => {
    expect(workshopChoiceOpen(open, now)).toBe(true)
  })

  it('follows the global switch and the registration window', () => {
    expect(workshopChoiceOpen({ ...open, globalRegistrationEnabled: false }, now)).toBe(false)
    expect(workshopChoiceOpen(open, Date.parse('2026-11-29T12:00:00Z'))).toBe(false)
    expect(workshopChoiceOpen(open, Date.parse('2026-12-04T00:00:00Z'))).toBe(false)
  })
})
