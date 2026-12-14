// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppSettingsPlain } from '../../src/lib/settings'

let settings: Partial<AppSettingsPlain>

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/congres/workshops' }))
vi.mock('../../src/app/congres/workshops/actions', () => ({ registerForWorkshop: vi.fn() }))
vi.mock('../../src/components/ui/ToastProvider', () => ({ useToast: () => ({ showToast: vi.fn() }) }))
vi.mock('../../src/hooks/useMongoUser', () => ({ useMongoUser: () => ({ user: { clerkId: 'u1' }, isLoading: false, error: null, profileMissing: false }) }))
vi.mock('../../src/contexts/AppSettingsContext', () => ({ useAppSettings: () => settings }))

const { default: WorkshopListClient } = await import('../../src/components/WorkshopListClient')
type Props = ComponentProps<typeof WorkshopListClient>

const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000)
const base = { description: 'Descriere', time: '10:00', location: 'Aula Mare', status: 'active' as const, createdAt: null, updatedAt: null, date: '2026-12-04T08:00:00Z' }
const workshops: Props['initialWorkshops'] = [
  { ...base, _id: 'a', title: 'Sutură', instructor: 'Dr. Pop', wsType: 'workshop', maxParticipants: 10, currentParticipants: 10, isRegistered: false },
  { ...base, _id: 'b', title: 'Ecografie', instructor: 'Dr. Ionescu', wsType: 'workshop', maxParticipants: 10, currentParticipants: 2, isRegistered: true },
  { ...base, _id: 'c', title: 'Deschidere', instructor: '', wsType: 'conferinta', maxParticipants: 0, currentParticipants: 40, isRegistered: false },
]

function renderFeed(props: Partial<Props> = {}) {
  return render(
    <WorkshopListClient initialWorkshops={workshops} isSignedIn holdsTicket allowedWorkshops={3} renderedAt={epoch('2026-12-01T00:00:00Z')} {...props} />,
  )
}

const titles = () => screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date('2026-12-01T00:00:00Z'))
  settings = {
    globalRegistrationEnabled: true, workshopVisibleToPublic: true, allowCancelRegistration: true,
    registrationStartTime: '2026-11-30T10:00:00Z', registrationDeadline: '2026-12-03T00:00:00Z',
  }
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('WorkshopListClient filters', () => {
  it('is a toggle group with one pressed chip and one tab stop', () => {
    renderFeed()
    const group = screen.getByRole('group', { name: 'Filtrează activitățile' })
    const chips = within(group).getAllByRole('button')
    expect(chips.map(chip => chip.textContent)).toEqual(['Toate', 'Workshopuri', 'Conferințe', 'Locuri libere', 'Ale mele'])
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true')
    expect(chips.filter(chip => chip.tabIndex === 0)).toHaveLength(1)
  })

  it('moves focus with the arrow keys and selects with Enter', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderFeed()
    const toate = screen.getByRole('button', { name: 'Toate' })
    toate.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: 'Workshopuri' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('button', { name: 'Ale mele' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(toate).toHaveFocus()
    await user.keyboard('{ArrowLeft}{Enter}')
    expect(screen.getByRole('button', { name: 'Ale mele' })).toHaveAttribute('aria-pressed', 'true')
    expect(titles()).toEqual(['Ecografie'])
  })

  it('filters by free seats and searches without diacritics', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderFeed()
    await user.click(screen.getByRole('button', { name: 'Locuri libere' }))
    expect(titles()).toEqual(['Ecografie', 'Deschidere'])
    await user.click(screen.getByRole('button', { name: 'Toate' }))
    await user.type(screen.getByRole('searchbox', { name: 'Caută o activitate' }), 'sutura')
    expect(titles()).toEqual(['Sutură'])
    expect(screen.getByText('1 activitate')).toBeInTheDocument()
  })

  it('hides "Ale mele" from visitors who are not signed in', () => {
    renderFeed({ isSignedIn: false, holdsTicket: false, allowedWorkshops: 0 })
    expect(screen.queryByRole('button', { name: 'Ale mele' })).not.toBeInTheDocument()
  })
})

describe('WorkshopListClient cards', () => {
  it('shows a seat meter with an accessible value, and "Complet" at zero', () => {
    renderFeed()
    const meters = screen.getAllByRole('meter', { name: 'Locuri libere' })
    expect(meters).toHaveLength(2)
    expect(meters[0]).toHaveAttribute('aria-valuetext', 'Complet')
    expect(meters[0]).toHaveAttribute('aria-valuenow', '0')
    expect(meters[1]).toHaveAttribute('aria-valuetext', '8 din 10 locuri libere')
    expect(meters[1]).toHaveAttribute('aria-valuemax', '10')
  })

  it('opens the details in a sheet and keeps the full page link', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderFeed()
    const card = screen.getByRole('link', { name: /Sutură/ })
    expect(card).toHaveAttribute('href', '/congres/workshops/a')
    await user.click(card)
    const dialog = screen.getByRole('dialog', { name: 'Sutură' })
    expect(within(dialog).getByRole('button', { name: 'Workshop complet' })).toBeDisabled()
    expect(within(dialog).getByRole('link', { name: 'Pagina completă a activității' })).toHaveAttribute('href', '/congres/workshops/a')
  })

  it('asks for confirmation before cancelling from the sheet', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderFeed()
    await user.click(screen.getByRole('link', { name: /Ecografie/ }))
    const dialog = screen.getByRole('dialog', { name: 'Ecografie' })
    const trigger = within(dialog).getByRole('button', { name: 'Anulează înregistrarea' })
    await user.click(trigger)
    const keep = within(dialog).getByRole('button', { name: 'Păstrează locul' })
    expect(keep).toHaveFocus()
    expect(within(dialog).getByRole('button', { name: 'Da, anulează' })).toHaveAttribute('type', 'submit')
    await user.click(keep)
    expect(within(dialog).getByRole('button', { name: 'Anulează înregistrarea' })).toHaveFocus()
  })
})

describe('WorkshopListClient choice counter', () => {
  it('pins how many workshops a ticket holder has chosen while the window is open', () => {
    renderFeed()
    expect(screen.getByText('1 din 3 workshopuri alese')).toBeInTheDocument()
    expect(screen.getByText('Mai poți alege 2')).toBeInTheDocument()
  })

  it('stays hidden without a ticket and after the deadline', () => {
    const { unmount } = renderFeed({ holdsTicket: false, allowedWorkshops: 0 })
    expect(screen.queryByText(/workshopuri alese/)).not.toBeInTheDocument()
    unmount()
    vi.setSystemTime(new Date('2026-12-04T00:00:00Z'))
    renderFeed({ renderedAt: epoch('2026-12-04T00:00:00Z') })
    expect(screen.queryByText(/workshopuri alese/)).not.toBeInTheDocument()
  })
})
