// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Isolated route test: auth, rate limiting and the database are replaced.
const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  findById: vi.fn(),
  findOne: vi.fn(),
  userFindOne: vi.fn(),
}))

vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireRole: mocks.requireRole, toAuthResponse: () => null }))
vi.mock('@/lib/request-security', () => ({ limitRequests: vi.fn(), requestErrorResponse: () => null }))
vi.mock('@/lib/ticket-entitlements', () => ({ entriesForTickets: vi.fn(async () => new Map()) }))
vi.mock('@/models', () => ({
  IssuedTicket: { findById: mocks.findById, findOne: mocks.findOne },
  User: { findOne: mocks.userFindOne },
}))

import { GET } from '@/app/api/admin/tickets/lookup/route'

const ID = '507f1f77bcf86cd799439011'
const lean = <T,>(value: T) => ({ lean: async () => value })
const ticket = { _id: ID, ticketNumber: 42, ticketTitle: 'Congres', status: 'active', category: 'congres', clerkId: 'user_1' }

function get(query: string) {
  return GET(new NextRequest(`http://localhost/api/admin/tickets/lookup?${query}`))
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireRole.mockResolvedValue({ clerkId: 'staff_1', role: 'moderator' })
  mocks.findById.mockReturnValue(lean(ticket))
  mocks.findOne.mockReturnValue(lean(ticket))
  mocks.userFindOne.mockReturnValue(lean({ firstName: 'Ana', lastName: 'Popescu', email: 'ana@example.com' }))
})

describe('GET /api/admin/tickets/lookup', () => {
  it('finds a scanned ticket by its id', async () => {
    const res = await get(`id=${ID}`)
    expect(res.status).toBe(200)
    expect(mocks.findById).toHaveBeenCalledWith(ID)
    expect(mocks.findOne).not.toHaveBeenCalled()
    await expect(res.json()).resolves.toMatchObject({ ticketId: ID, ticketNumber: 42, owner: { name: 'Ana Popescu' } })
  })

  it('still finds a typed ticket by its number', async () => {
    const res = await get('number=42')
    expect(res.status).toBe(200)
    expect(mocks.findOne).toHaveBeenCalledWith({ ticketNumber: 42 })
  })

  it('rejects a malformed id before touching the database', async () => {
    const res = await get('id=%7B%22%24ne%22%3A1%7D')
    expect(res.status).toBe(400)
    expect(mocks.findById).not.toHaveBeenCalled()
  })

  it('answers 404 for an unknown ticket', async () => {
    mocks.findById.mockReturnValue(lean(null))
    expect((await get(`id=${ID}`)).status).toBe(404)
  })

  it('stays staff only', async () => {
    mocks.requireRole.mockRejectedValue(new Error('forbidden'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect((await get(`id=${ID}`)).status).toBe(500)
    expect(mocks.findById).not.toHaveBeenCalled()
  })
})
