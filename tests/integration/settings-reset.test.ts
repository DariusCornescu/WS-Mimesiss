// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  create: vi.fn(),
}))

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn, updateTag: vi.fn() }))
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }))
vi.mock('@/models', () => ({
  AppSettings: { findOne: mocks.findOne, findByIdAndUpdate: mocks.findByIdAndUpdate, create: mocks.create },
}))

import { resetAppSettings } from '@/lib/settings'

const DATE_FIELDS = [
  'registrationStartTime',
  'registrationDeadline',
  'ticketSalesStartTime',
  'ballTicketAvailableFrom',
  'ballTicketAvailableTo',
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe('resetAppSettings', () => {
  it('clears every date window explicitly so a past deadline stops blocking', async () => {
    mocks.findOne.mockResolvedValue({ _id: 'settings' })
    mocks.findByIdAndUpdate.mockResolvedValue({ _id: 'settings' })

    await resetAppSettings()

    const [, update] = mocks.findByIdAndUpdate.mock.calls[0]
    for (const field of DATE_FIELDS) {
      expect(update.$set).toHaveProperty(field, null)
    }
    expect(update.$set).toMatchObject({ paymentsEnabled: false, eventMode: 'workshops' })
  })

  it('creates the document with cleared windows when none exists', async () => {
    mocks.findOne.mockResolvedValue(null)
    await resetAppSettings()
    for (const field of DATE_FIELDS) {
      expect(mocks.create.mock.calls[0][0]).toHaveProperty(field, null)
    }
  })
})
