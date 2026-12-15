import { describe, expect, it } from 'vitest'
import {
  attendancePatchInput,
  issuedTicketStatusInput,
  manualPaymentInput,
  objectId,
  parseWith,
  paymentIntentInput,
  registrationInput,
  settingsInput,
  ticketCreateInput,
  userRoleInput,
  workshopInput,
  CONFERENCE_CAPACITY,
} from '@/lib/validation'

const ID = '0123456789abcdefABCDEF01'

describe('objectId', () => {
  it('accepts exactly 24 hex characters', () => {
    expect(objectId.safeParse(ID).success).toBe(true)
  })

  it.each([
    ['too short', ID.slice(1)],
    ['too long', `${ID}0`],
    ['non-hex', 'g'.repeat(24)],
    ['query operator object', { $ne: null }],
    ['number', 123],
  ])('rejects %s', (_label, value) => {
    expect(objectId.safeParse(value).success).toBe(false)
  })
})

describe('parseWith', () => {
  it('returns parsed data on success', () => {
    expect(parseWith(registrationInput, { workshopId: ID, action: 'register' })).toEqual({
      ok: true,
      data: { workshopId: ID, action: 'register' },
    })
  })

  it('returns only the first issue as a user-facing message', () => {
    expect(parseWith(registrationInput, { workshopId: 'x', action: 'delete' })).toEqual({
      ok: false,
      error: 'Identificator invalid',
    })
    expect(parseWith(registrationInput, { workshopId: ID, action: 'delete' })).toEqual({
      ok: false,
      error: 'Acțiune invalidă',
    })
  })
})

describe('paymentIntentInput', () => {
  it('coerces form quantities and defaults to one ticket', () => {
    expect(paymentIntentInput.parse({ ticketId: ID, quantity: '2' }).quantity).toBe(2)
    expect(paymentIntentInput.parse({ ticketId: ID }).quantity).toBe(1)
  })

  it.each([0, -1, 1.5, 51, 'abc'])('rejects quantity %s', quantity => {
    expect(paymentIntentInput.safeParse({ ticketId: ID, quantity }).success).toBe(false)
  })

  it('rejects operator injection in the ticket id', () => {
    expect(paymentIntentInput.safeParse({ ticketId: { $gt: '' }, quantity: 1 }).success).toBe(false)
  })
})

describe('manualPaymentInput', () => {
  it('drops fields outside the whitelist and applies defaults', () => {
    const parsed = manualPaymentInput.parse({ clerkId: ' user_1 ', ticketId: ID, amount: 2000, role: 'admin', fulfillmentComplete: true })
    expect(parsed).toEqual({ clerkId: 'user_1', ticketId: ID, amount: 2000, currency: 'RON', status: 'completed', quantity: 1 })
    expect(parsed).not.toHaveProperty('role')
    expect(parsed).not.toHaveProperty('fulfillmentComplete')
  })

  it.each([-100, 10.5])('rejects negative or fractional amount %s', amount => {
    expect(manualPaymentInput.safeParse({ clerkId: 'user_1', ticketId: ID, amount }).success).toBe(false)
  })

  it('accepts 0 for a complimentary ticket', () => {
    expect(manualPaymentInput.safeParse({ clerkId: 'user_1', ticketId: ID, amount: 0 }).success).toBe(true)
  })
})

describe('ticketCreateInput', () => {
  const ticket = { title: ' Bal ', description: 'Bilet', price: 20, features: ['Acces'], type: 'bal' }

  it('trims text fields', () => {
    expect(ticketCreateInput.parse(ticket).title).toBe('Bal')
  })

  it('reports Romanian messages for invalid price and empty title', () => {
    expect(parseWith(ticketCreateInput, { ...ticket, price: -1 })).toEqual({ ok: false, error: 'Prețul nu poate fi negativ' })
    expect(parseWith(ticketCreateInput, { ...ticket, title: '   ' })).toEqual({ ok: false, error: 'Titlul este obligatoriu' })
  })

  it('keeps paid prices at or above the 2 RON card minimum', () => {
    expect(parseWith(ticketCreateInput, { ...ticket, price: 1 })).toEqual({ ok: false, error: 'Prețul minim pentru plata cu cardul este 2 RON' })
    expect(ticketCreateInput.safeParse({ ...ticket, price: 2 }).success).toBe(true)
    expect(ticketCreateInput.safeParse({ ...ticket, price: 0 }).success).toBe(true)
  })

  it('rejects non-finite prices and unknown categories', () => {
    expect(ticketCreateInput.safeParse({ ...ticket, price: Number.POSITIVE_INFINITY }).success).toBe(false)
    expect(ticketCreateInput.safeParse({ ...ticket, category: 'vip' }).success).toBe(false)
  })

  it('accepts a whole number of extra workshops from 0 to 5', () => {
    expect(ticketCreateInput.parse({ ...ticket, extraWorkshops: 1 }).extraWorkshops).toBe(1)
    for (const extraWorkshops of [-1, 1.5, 6]) {
      expect(ticketCreateInput.safeParse({ ...ticket, extraWorkshops }).success).toBe(false)
    }
  })
})

describe('role and status inputs', () => {
  it('only accepts known roles and user types', () => {
    expect(userRoleInput.safeParse({ userId: 'u', role: 'moderator', userType: 'rezident' }).success).toBe(true)
    expect(userRoleInput.safeParse({ userId: 'u', role: 'moderator' }).success).toBe(true)
    // An empty type would clear it and send the user back to profile completion.
    expect(userRoleInput.safeParse({ userId: 'u', role: 'moderator', userType: '' }).success).toBe(false)
    expect(userRoleInput.safeParse({ userId: 'u', role: 'superadmin' }).success).toBe(false)
    expect(userRoleInput.safeParse({ userId: 'u', role: 'user', userType: 'profesor' }).success).toBe(false)
  })

  it('only accepts known issued-ticket statuses and boolean attendance', () => {
    expect(issuedTicketStatusInput.safeParse({ ticketId: ID, status: 'used' }).success).toBe(true)
    expect(issuedTicketStatusInput.safeParse({ ticketId: ID, status: 'refunded' }).success).toBe(false)
    expect(attendancePatchInput.safeParse({ registrationId: ID, confirmed: 'true' }).success).toBe(false)
  })

  it('accepts open-capacity conferences but caps workshops at 1000 seats', () => {
    const base = { title: 'Conferință', description: 'Descriere' }
    expect(workshopInput.safeParse({ ...base, maxParticipants: CONFERENCE_CAPACITY, wsType: 'conferinta' }).success).toBe(true)
    expect(workshopInput.safeParse({ ...base, maxParticipants: 1000, wsType: 'workshop' }).success).toBe(true)
    expect(workshopInput.safeParse({ ...base, maxParticipants: 1001, wsType: 'workshop' }).success).toBe(false)
  })

  it('falls back to a workshop type instead of failing on unknown values', () => {
    const parsed = workshopInput.parse({ title: 'Atelier', description: 'Descriere', maxParticipants: 10, wsType: 'altceva' })
    expect(parsed.wsType).toBe('workshop')
  })
})

describe('settingsInput', () => {
  const base = {
    globalRegistrationEnabled: true,
    paymentsEnabled: true,
    workshopVisibleToPublic: true,
    allowCancelRegistration: true,
    defaultMaxParticipants: 20,
    eventMode: 'workshops',
    ballMaxTicketsPerUser: 2,
  }
  const early = new Date('2026-03-01T10:00:00Z')
  const late = new Date('2026-03-10T10:00:00Z')

  it('accepts windows that open before they close, or are open-ended', () => {
    expect(settingsInput.safeParse({ ...base, registrationStartTime: early, registrationDeadline: late }).success).toBe(true)
    expect(settingsInput.safeParse({ ...base, ballTicketAvailableFrom: early, ballTicketAvailableTo: null }).success).toBe(true)
  })

  it('rejects a registration window that closes before it opens', () => {
    expect(parseWith(settingsInput, { ...base, registrationStartTime: late, registrationDeadline: early })).toEqual({
      ok: false,
      error: 'Data de începere a înregistrărilor trebuie să fie înaintea datei limită.',
    })
  })

  it('rejects a ball sales window that closes before it opens', () => {
    expect(parseWith(settingsInput, { ...base, ballTicketAvailableFrom: late, ballTicketAvailableTo: late })).toEqual({
      ok: false,
      error: 'Începutul vânzării biletelor de bal trebuie să fie înaintea încheierii ei.',
    })
  })
})
