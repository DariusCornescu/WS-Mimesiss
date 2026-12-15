// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireRole: vi.fn(), requireRoleAction: vi.fn() }))
vi.mock('@/lib/registration', () => ({ registerUserForWorkshop: vi.fn(), logRegistrationChanges: vi.fn(), backfillRegistrationLog: vi.fn() }))
vi.mock('@/lib/settings', () => ({ getUncachedAppSettings: vi.fn() }))
vi.mock('@/lib/path-choice', () => ({ syncPathWorkshops: vi.fn() }))
vi.mock('@/lib/editions', () => ({ getActiveEdition: vi.fn() }))
vi.mock('@/models', () => ({
  Workshop: {
    find: () => ({ sort: () => ({ lean: async () => [{ _id: 'w1', title: 'Sutura', wsType: 'workshop' }] }) }),
  },
  Registration: {
    aggregate: async () => [{ user: { firstName: '=HYPERLINK("https://evil","Click")', lastName: 'Pop', email: 'a@example.com' } }],
  },
  User: {},
}))

import { generateWorkshopsReport } from '@/app/admin/workshops/actions'

describe('generateWorkshopsReport', () => {
  it('neutralises formulas from participant names and links to the public workshop page', async () => {
    const csv = await generateWorkshopsReport()
    const row = csv.split('\n')[1]
    expect(row).toContain('"\'=HYPERLINK(""https://evil"",""Click"")"')
    expect(row).toContain('"https://asmm.ro/congres/workshops/w1"')
  })
})
