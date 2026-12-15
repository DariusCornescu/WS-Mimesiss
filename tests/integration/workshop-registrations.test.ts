// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ registrationFind: vi.fn(), userFind: vi.fn() }))

vi.mock('@/models', () => ({
  Registration: { find: mocks.registrationFind },
  User: { find: mocks.userFind },
}))

import { registrationsByWorkshop } from '@/lib/workshop-registrations'

const user = (clerkId: string) => ({ _id: `id_${clerkId}`, clerkId, email: `${clerkId}@example.com`, firstName: 'A', lastName: 'B', role: 'user', userType: 'student' })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('registrationsByWorkshop', () => {
  it('groups every workshop in two queries, whatever the number of workshops', async () => {
    mocks.registrationFind.mockReturnValue({
      select: () => ({
        lean: async () => [
          { userId: 'u1', workshopId: 'w1', attendance: { confirmed: true } },
          { userId: 'u2', workshopId: 'w1' },
          { userId: 'u1', workshopId: 'w2' },
          { userId: 'gone', workshopId: 'w2' },
        ],
      }),
    })
    mocks.userFind.mockReturnValue({ lean: async () => [user('u1'), user('u2')] })

    const grouped = await registrationsByWorkshop(['w1', 'w2', 'w3'])

    expect(mocks.registrationFind).toHaveBeenCalledTimes(1)
    expect(mocks.userFind).toHaveBeenCalledTimes(1)
    expect(mocks.userFind).toHaveBeenCalledWith({ clerkId: { $in: ['u1', 'u2', 'gone'] } })
    expect(grouped.get('w1')?.map(u => [u.clerkId, u.attendance?.confirmed])).toEqual([['u1', true], ['u2', false]])
    expect(grouped.get('w2')?.map(u => u.clerkId)).toEqual(['u1'])
    expect(grouped.get('w3')).toEqual([])
  })

  it('skips the database for an empty list', async () => {
    expect((await registrationsByWorkshop([])).size).toBe(0)
    expect(mocks.registrationFind).not.toHaveBeenCalled()
  })
})
