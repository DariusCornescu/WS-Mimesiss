// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Isolated action test: the auth provider, the database and the models are
// replaced, so the order of side effects can be observed without either.
const mocks = vi.hoisted(() => {
  const calls: string[] = []
  return {
    calls,
    requireRole: vi.fn(),
    deleteClerkUser: vi.fn(),
    updateUserMetadata: vi.fn(),
    userFindOne: vi.fn(),
    userCount: vi.fn(),
    userFindOneAndUpdate: vi.fn(),
    userFindOneAndDelete: vi.fn(),
    registrationFind: vi.fn(),
    registrationFindOneAndDelete: vi.fn(),
    workshopUpdateOne: vi.fn(),
    ticketUpdateMany: vi.fn(),
  }
})

vi.mock('@clerk/nextjs/server', () => ({
  currentUser: vi.fn(),
  clerkClient: async () => ({
    users: { deleteUser: mocks.deleteClerkUser, updateUserMetadata: mocks.updateUserMetadata },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }))
vi.mock('@/lib/auth', () => {
  class AuthError extends Error {
    constructor(public status: number, message: string) { super(message) }
  }
  return { AuthError, requireRole: mocks.requireRole }
})
vi.mock('@/models', () => ({
  User: {
    findOne: mocks.userFindOne,
    countDocuments: mocks.userCount,
    findOneAndUpdate: mocks.userFindOneAndUpdate,
    findOneAndDelete: mocks.userFindOneAndDelete,
  },
  Registration: {
    find: mocks.registrationFind,
    findOneAndDelete: mocks.registrationFindOneAndDelete,
    countDocuments: vi.fn(),
  },
  Workshop: { updateOne: mocks.workshopUpdateOne },
  IssuedTicket: { updateMany: mocks.ticketUpdateMany, countDocuments: vi.fn() },
}))

import { deleteUser, updateUserRole } from '@/app/admin/users/actions'

const WORKSHOP_ID = '507f1f77bcf86cd799439011'

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.append(key, value)
  return data
}

function track<T>(name: string, value?: T) {
  return async () => {
    mocks.calls.push(name)
    return value
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.calls.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  mocks.requireRole.mockResolvedValue({ clerkId: 'user_admin', role: 'admin' })
  mocks.userFindOne.mockResolvedValue({ clerkId: 'user_target', role: 'user' })
  mocks.userCount.mockResolvedValue(2)
  mocks.deleteClerkUser.mockImplementation(track('clerk.delete'))
  mocks.registrationFind.mockReturnValue({
    select: () => ({ lean: async () => [{ _id: 'reg_1', workshopId: WORKSHOP_ID }] }),
  })
  mocks.registrationFindOneAndDelete.mockImplementation(track('registration.delete', { _id: 'reg_1' }))
  mocks.workshopUpdateOne.mockImplementation(track('workshop.release'))
  mocks.ticketUpdateMany.mockImplementation(track('tickets.cancel'))
  mocks.userFindOneAndDelete.mockImplementation(track('user.delete'))
})

describe('deleteUser', () => {
  it('deletes the login before touching registrations, seats and tickets', async () => {
    const result = await deleteUser(form({ userId: 'user_target' }))
    expect(result).toEqual(expect.objectContaining({ success: true }))
    expect(mocks.calls).toEqual(['clerk.delete', 'registration.delete', 'workshop.release', 'tickets.cancel', 'user.delete'])
  })

  it('leaves tickets and registrations untouched when the login delete fails', async () => {
    mocks.deleteClerkUser.mockRejectedValue(Object.assign(new Error('rate limited'), { status: 429 }))
    const result = await deleteUser(form({ userId: 'user_target' }))
    expect(result.success).toBe(false)
    expect(result).toHaveProperty('error', expect.stringContaining('au rămas neschimbate'))
    expect(mocks.registrationFindOneAndDelete).not.toHaveBeenCalled()
    expect(mocks.ticketUpdateMany).not.toHaveBeenCalled()
    expect(mocks.userFindOneAndDelete).not.toHaveBeenCalled()
  })

  it('treats a login that is already gone as deleted and finishes the cleanup', async () => {
    mocks.deleteClerkUser.mockRejectedValue(Object.assign(new Error('not found'), { status: 404 }))
    const result = await deleteUser(form({ userId: 'user_target' }))
    expect(result.success).toBe(true)
    expect(mocks.ticketUpdateMany).toHaveBeenCalled()
    expect(mocks.userFindOneAndDelete).toHaveBeenCalled()
  })

  it('does not release a seat for a registration another attempt already removed', async () => {
    mocks.registrationFindOneAndDelete.mockResolvedValue(null)
    await deleteUser(form({ userId: 'user_target' }))
    expect(mocks.workshopUpdateOne).not.toHaveBeenCalled()
  })

  it('returns the last-admin refusal as a value', async () => {
    mocks.userFindOne.mockResolvedValue({ clerkId: 'user_target', role: 'admin' })
    mocks.userCount.mockResolvedValue(1)
    const result = await deleteUser(form({ userId: 'user_target' }))
    expect(result).toEqual({ success: false, error: 'Nu puteți șterge ultimul administrator din sistem.' })
    expect(mocks.deleteClerkUser).not.toHaveBeenCalled()
  })
})

describe('updateUserRole', () => {
  beforeEach(() => {
    mocks.userFindOneAndUpdate.mockResolvedValue({ clerkId: 'user_target' })
  })

  it('leaves the account type alone when none is chosen', async () => {
    const result = await updateUserRole(form({ userId: 'user_target', role: 'moderator', userType: '' }))
    expect(result.success).toBe(true)
    expect(mocks.userFindOneAndUpdate).toHaveBeenCalledWith(
      { clerkId: 'user_target' },
      { role: 'moderator' },
      expect.objectContaining({ runValidators: true, upsert: false })
    )
  })

  it('reports success when only the auth-provider mirror fails', async () => {
    mocks.updateUserMetadata.mockRejectedValue(new Error('provider down'))
    const result = await updateUserRole(form({ userId: 'user_target', role: 'user', userType: 'rezident' }))
    expect(result.success).toBe(true)
  })

  it('returns a missing user as a value instead of throwing', async () => {
    mocks.userFindOneAndUpdate.mockResolvedValue(null)
    const result = await updateUserRole(form({ userId: 'user_target', role: 'user' }))
    expect(result).toEqual({ success: false, error: 'Utilizatorul nu a fost găsit.' })
  })
})
