// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Onboarding gate: pages redirect to the profile form, route handlers get a
// typed 403 instead of a redirect their try/catch would turn into a 500.
const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  redirect: vi.fn((url: string) => { throw new Error('NEXT_REDIRECT:' + url) }),
}))

vi.mock('@clerk/nextjs/server', () => ({ currentUser: mocks.currentUser }))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('@/lib/mongodb', () => ({ default: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/models', () => ({ User: { findOne: mocks.findOne, findOneAndUpdate: mocks.findOneAndUpdate } }))

import { ProfileIncompleteError, requireRole, requireRoleOrRedirect, syncUserWithDatabase, toAuthResponse } from '@/lib/auth'

const clerkUser = { id: 'user_a', primaryEmailAddress: { emailAddress: 'a@example.com' }, emailAddresses: [] }
const complete = { clerkId: 'user_a', email: 'a@example.com', role: 'moderator', firstName: 'Ana', lastName: 'Pop', userType: 'student' }

function stored(record: object | null) {
  mocks.findOne.mockReturnValue({ lean: async () => record })
  mocks.findOneAndUpdate.mockReturnValue({ lean: async () => record })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.currentUser.mockResolvedValue(clerkUser)
})

describe('incomplete profile', () => {
  it('makes requireRole throw a 403 the route handlers can answer with', async () => {
    stored({ clerkId: 'user_a', role: 'moderator', userType: null })
    const error = await requireRole('admin', 'moderator').catch(e => e)
    expect(error).toBeInstanceOf(ProfileIncompleteError)
    expect(mocks.redirect).not.toHaveBeenCalled()
    const response = toAuthResponse(error)
    expect(response?.status).toBe(403)
    expect(await response?.json()).toEqual({ error: 'Completează-ți profilul înainte de a continua.' })
  })

  it('still redirects pages to the profile form, keeping the return path', async () => {
    stored(null)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(syncUserWithDatabase(clerkUser as any, { returnTo: '/payment' })).rejects.toThrow('NEXT_REDIRECT:/auth/complete-profile?redirect_url=%2Fpayment')
    await expect(requireRoleOrRedirect('admin')).rejects.toThrow('NEXT_REDIRECT:/auth/complete-profile')
  })

  it('lets a complete profile through', async () => {
    stored(complete)
    await expect(requireRole('moderator')).resolves.toMatchObject({ clerkId: 'user_a' })
  })
})
