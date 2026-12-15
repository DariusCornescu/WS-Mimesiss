// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Isolated action test: auth, the database and stock counting are replaced.
const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  ticketsTaken: vi.fn(),
  paymentExists: vi.fn(),
  attemptExists: vi.fn(),
  issuedExists: vi.fn(),
  deleteOne: vi.fn(),
  requireRoleAction: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireRole: vi.fn(), requireRoleAction: mocks.requireRoleAction }))
vi.mock('@/lib/ticket-stock', () => ({ ticketsTaken: mocks.ticketsTaken }))
vi.mock('@/models/PaymentAttempt', () => ({ PaymentAttempt: { exists: mocks.attemptExists } }))
vi.mock('@/models', () => ({
  Ticket: { findById: mocks.findById, deleteOne: mocks.deleteOne },
  Payment: { exists: mocks.paymentExists },
  IssuedTicket: { exists: mocks.issuedExists },
}))

import { deleteTicket, updateTicket } from '@/app/admin/tickets/actions'

const ID = '507f1f77bcf86cd799439011'
let ticket: Record<string, unknown> & { save: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  mocks.requireRoleAction.mockResolvedValue(null)
  ticket = {
    title: 'Congres', description: 'Acces', price: 100, features: ['Acces'], type: 'congres',
    enabled: true, category: 'workshop', workshopAccess: true, extraWorkshops: 0, maxQuantity: null,
    save: vi.fn(),
  }
  mocks.findById.mockResolvedValue(ticket)
  mocks.ticketsTaken.mockResolvedValue(new Map([[ID, 200]]))
  mocks.paymentExists.mockResolvedValue(null)
  mocks.attemptExists.mockResolvedValue(null)
  mocks.issuedExists.mockResolvedValue(null)
})

describe('updateTicket on a ticket type that has sold', () => {
  it('refuses to remove workshop access from existing buyers', async () => {
    const result = await updateTicket(ID, { workshopAccess: false })
    expect(result.success).toBe(false)
    expect(result).toHaveProperty('error', expect.stringContaining('200 vânzări'))
    expect(ticket.save).not.toHaveBeenCalled()
  })

  it('refuses to turn it into an add-on', async () => {
    const result = await updateTicket(ID, { extraWorkshops: 1 })
    expect(result.success).toBe(false)
    expect(ticket.save).not.toHaveBeenCalled()
  })

  it('still saves changes that leave entitlements alone', async () => {
    const result = await updateTicket(ID, { title: 'Congres 2026', workshopAccess: true, category: 'workshop', extraWorkshops: 0 })
    expect(result).toEqual({ success: true })
    expect(ticket.save).toHaveBeenCalled()
    expect(ticket.title).toBe('Congres 2026')
  })

  it('allows entitlement changes before the first sale', async () => {
    mocks.ticketsTaken.mockResolvedValue(new Map([[ID, 0]]))
    const result = await updateTicket(ID, { workshopAccess: false })
    expect(result).toEqual({ success: true })
    expect(ticket.workshopAccess).toBe(false)
  })

  it('returns validation errors as values', async () => {
    const result = await updateTicket(ID, { price: 1 })
    expect(result).toEqual({ success: false, error: 'Prețul minim pentru plata cu cardul este 2 RON' })
  })
})

describe('deleteTicket', () => {
  it('returns the refusal reason when the ticket has payments', async () => {
    mocks.paymentExists.mockResolvedValue({ _id: 'p' })
    const result = await deleteTicket(ID)
    expect(result).toEqual({ success: false, error: expect.stringContaining('Dezactivează-l în schimb') })
    expect(mocks.deleteOne).not.toHaveBeenCalled()
  })

  it('deletes a ticket with no sales', async () => {
    mocks.deleteOne.mockResolvedValue({ deletedCount: 1 })
    expect(await deleteTicket(ID)).toEqual({ success: true })
  })
})
