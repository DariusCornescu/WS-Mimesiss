// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ findByIdAndUpdate: vi.fn() }))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireRole: vi.fn(), requireRoleAction: vi.fn(async () => null) }))
vi.mock('@/lib/registration', () => ({ registerUserForWorkshop: vi.fn(), logRegistrationChanges: vi.fn(), backfillRegistrationLog: vi.fn() }))
vi.mock('@/lib/settings', () => ({ getUncachedAppSettings: vi.fn() }))
vi.mock('@/lib/path-choice', () => ({ syncPathWorkshops: vi.fn() }))
vi.mock('@/lib/editions', () => ({ getActiveEdition: vi.fn() }))
vi.mock('@/models', () => ({
  Workshop: { findById: async () => ({ currentParticipants: 18 }), findByIdAndUpdate: mocks.findByIdAndUpdate },
  Registration: {},
  User: {},
}))

import { updateWorkshop } from '@/app/admin/workshops/actions'

describe('updateWorkshop', () => {
  it('explains, as a value, that capacity cannot drop below the registrations', async () => {
    const form = new FormData()
    form.append('title', 'Sutura')
    form.append('description', 'Atelier practic')
    form.append('maxParticipants', '15')
    form.append('type', 'workshop')

    const result = await updateWorkshop('507f1f77bcf86cd799439011', form)

    expect(result).toEqual({ success: false, error: expect.stringContaining('(18)') })
    expect(mocks.findByIdAndUpdate).not.toHaveBeenCalled()
  })
})
