// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Workshop } from '@/types/models'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/congres/workshops' }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: { id: 'user_a' }, isLoaded: true }) }))
vi.mock('@/components/ui/ToastProvider', () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock('@/app/congres/workshops/actions', () => ({ registerForWorkshop: vi.fn() }))
vi.mock('@/contexts/AppSettingsContext', () => ({
  useAppSettings: () => ({ globalRegistrationEnabled: true, registrationStartTime: null, registrationDeadline: null }),
}))

import { WorkshopRegistrationButton } from '@/components/WorkshopRegistrationButton'

const workshop = { _id: 'w1', wsType: 'workshop', currentParticipants: 0, maxParticipants: 10 } as unknown as Workshop

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('WorkshopRegistrationButton for a signed-in user without a profile', () => {
  it('links to the profile form with a way back instead of showing an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":"User not found"}', { status: 404 })))
    render(<WorkshopRegistrationButton workshop={workshop} isRegistered={false} renderedAt={Math.floor(Date.now() / 1000)} holdsTicket />)
    const link = await screen.findByRole('link', { name: 'Completează-ți profilul pentru a te înregistra' })
    expect(link).toHaveAttribute('href', '/auth/complete-profile?redirect_url=%2Fcongres%2Fworkshops')
    expect(screen.queryByText('Eroare la încărcarea datelor utilizatorului')).not.toBeInTheDocument()
  })

  it('still reports a real loading failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })))
    render(<WorkshopRegistrationButton workshop={workshop} isRegistered={false} renderedAt={Math.floor(Date.now() / 1000)} holdsTicket />)
    expect(await screen.findByText('Eroare la încărcarea datelor utilizatorului')).toBeInTheDocument()
  })
})
