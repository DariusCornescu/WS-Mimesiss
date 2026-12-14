// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppSettingsPlain } from '../../src/lib/settings'
import type { Workshop } from '../../src/types/models'

const refresh = vi.fn()
let settings: Partial<AppSettingsPlain>

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }), usePathname: () => '/congres/workshops' }))
vi.mock('../../src/app/congres/workshops/actions', () => ({ registerForWorkshop: vi.fn() }))
vi.mock('../../src/components/ui/ToastProvider', () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock('../../src/hooks/useMongoUser', () => ({ useMongoUser: () => ({ user: { clerkId: 'u1' }, isLoading: false, error: null, profileMissing: false }) }))
vi.mock('../../src/contexts/AppSettingsContext', () => ({ useAppSettings: () => settings }))

const { WorkshopRegistrationButton } = await import('../../src/components/WorkshopRegistrationButton')

const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000)
const workshop: Workshop = {
  _id: 'w1', title: 'Atelier', description: 'Test', date: '2026-12-04', time: '10:00', location: 'Aula',
  maxParticipants: 10, currentParticipants: 2, instructor: 'Dr. Pop', status: 'active', wsType: 'workshop',
}

beforeEach(() => {
  vi.useFakeTimers()
  refresh.mockClear()
  settings = {
    globalRegistrationEnabled: true, allowCancelRegistration: true,
    registrationStartTime: '2026-11-30T10:00:00Z', registrationDeadline: '2026-12-03T00:00:00Z',
  }
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('WorkshopRegistrationButton', () => {
  it('opens registration when the start time passes, without a reload', () => {
    vi.setSystemTime(new Date('2026-11-30T09:59:59Z'))
    render(<WorkshopRegistrationButton workshop={workshop} isRegistered={false} holdsTicket renderedAt={epoch('2026-11-30T09:59:59Z')} />)
    expect(screen.getByText('Înregistrările sunt închise')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(2000) })
    expect(screen.getByRole('button', { name: 'Înregistrează-te acum' })).toBeInTheDocument()
    expect(refresh).toHaveBeenCalled()
  })

  it('offers a ticket purchase instead of an active button without a ticket', () => {
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'))
    render(<WorkshopRegistrationButton workshop={workshop} isRegistered={false} holdsTicket={false} renderedAt={epoch('2026-12-01T00:00:00Z')} />)
    expect(screen.queryByRole('button', { name: 'Înregistrează-te acum' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cumpără bilet pentru a te înscrie' })).toHaveAttribute('href', '/payment')
  })

  it('keeps showing a registered user their place after the deadline', () => {
    vi.setSystemTime(new Date('2026-12-04T00:00:00Z'))
    render(<WorkshopRegistrationButton workshop={workshop} isRegistered holdsTicket renderedAt={epoch('2026-12-04T00:00:00Z')} />)
    expect(screen.getByText('Ești înscris la această activitate')).toBeInTheDocument()
    expect(screen.getByText('Înregistrările la workshop-uri s-au încheiat')).toBeInTheDocument()
  })

  it('hides cancel when cancelling is switched off', () => {
    settings.allowCancelRegistration = false
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'))
    render(<WorkshopRegistrationButton workshop={workshop} isRegistered holdsTicket renderedAt={epoch('2026-12-01T00:00:00Z')} />)
    expect(screen.getByText('Ești înscris la această activitate')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Anulează înregistrarea' })).not.toBeInTheDocument()
  })
})
