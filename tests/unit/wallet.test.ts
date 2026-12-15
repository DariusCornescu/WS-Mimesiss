import { describe, expect, it } from 'vitest'
import { attendancePass, attendanceStatus, holderName, personalPass, orderPasses, passStatus, ticketNumberLabel, ticketPass, type WalletPass } from '@/lib/wallet'
import { ticketEntries } from '@/lib/ticket-entries'

const ticket = (overrides: Partial<Parameters<typeof ticketPass>[0]> = {}) => ({
  _id: 'abc123',
  ticketNumber: 7,
  ticketTitle: 'Bilet bal',
  category: 'ball' as const,
  status: 'active' as const,
  ...overrides,
})

describe('passStatus', () => {
  it('maps stored ticket states to pass states', () => {
    expect(passStatus('active')).toBe('valid')
    expect(passStatus('used')).toBe('used')
    expect(passStatus('cancelled')).toBe('cancelled')
  })
})

describe('ticketNumberLabel', () => {
  it('pads to four digits', () => {
    expect(ticketNumberLabel(7)).toBe('0007')
    expect(ticketNumberLabel(12345)).toBe('12345')
  })
})

describe('holderName', () => {
  it('prefers the full name and falls back to the email', () => {
    expect(holderName({ firstName: 'Ana', lastName: 'Pop', email: 'a@x.ro' })).toBe('Ana Pop')
    expect(holderName({ firstName: ' ', lastName: '', email: 'a@x.ro' })).toBe('a@x.ro')
  })
})

describe('ticketPass', () => {
  it('encodes the issued ticket id, never the payment', () => {
    const pass = ticketPass(ticket(), { holder: 'Ana Pop', eventLabel: 'Bal' })
    expect(pass).toMatchObject({ id: 'abc123', number: '0007', status: 'valid', qrPath: '/ticket/abc123', kind: 'ticket' })
  })

  it('describes covered workshops and entries left', () => {
    const entries = ticketEntries({ status: 'active', entriesUsed: 1 }, 3, 1)
    const pass = ticketPass(ticket({ category: 'workshop' }), { holder: 'Ana', eventLabel: 'Congres', entries })
    expect(pass.detail).toBe('3 workshopuri (include 1 suplimentar) · intrări rămase: 2 din 3')
  })
})

describe('attendanceStatus', () => {
  it('offers the personal code for registrations and for payments without a ticket QR', () => {
    expect(attendanceStatus({ registration: true, liveTicket: false, payment: false })).toBe('registered')
    expect(attendanceStatus({ registration: false, liveTicket: true, payment: true })).toBe('ticket')
    expect(attendanceStatus({ registration: false, liveTicket: false, payment: true })).toBe('payment')
    expect(attendanceStatus({ registration: false, liveTicket: false, payment: false })).toBe('none')
  })

  it('turns the personal code into an entry code for a payment without a ticket', () => {
    expect(personalPass('payment', 'user_1', 'Ana')).toMatchObject({ kind: 'attendance', eventLabel: 'Cod de intrare', qrPath: '/qr/user_1', actionLabel: 'Arată la intrare' })
    expect(personalPass('registered', 'user_1', 'Ana')).toMatchObject({ eventLabel: 'Prezență la workshopuri', actionLabel: 'Arată la workshop' })
    expect(personalPass('ticket', 'user_1', 'Ana')).toBeNull()
    expect(personalPass('none', 'user_1', 'Ana')).toBeNull()
  })
})

describe('orderPasses', () => {
  const p = (id: string, status: WalletPass['status']): WalletPass => ({ ...ticketPass(ticket({ _id: id }), { holder: 'A', eventLabel: 'E' }), status })
  const categories: Record<string, 'ball' | 'workshop'> = { b: 'ball', w: 'workshop', u: 'ball', c: 'ball' }

  it('puts valid tickets of the current mode first, then the attendance code, then used ones, and drops cancelled', () => {
    const passes = [p('u', 'used'), attendancePass('user_1', 'A'), p('w', 'valid'), p('c', 'cancelled'), p('b', 'valid')]
    const ordered = orderPasses(passes, true, pass => categories[pass.id] ?? null)
    expect(ordered.map(pass => pass.id)).toEqual(['b', 'w', 'attendance-user_1', 'u'])
  })

  it('keeps workshop tickets first outside ball mode', () => {
    const ordered = orderPasses([p('b', 'valid'), p('w', 'valid')], false, pass => categories[pass.id] ?? null)
    expect(ordered.map(pass => pass.id)).toEqual(['w', 'b'])
  })
})
