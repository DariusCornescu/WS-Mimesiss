// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import EnhancedTicketSelector from '../../src/components/payments/EnhancedTicketSelector'
import type { Ticket } from '../../src/types/models'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))
// The server action and the Stripe form are out of scope here.
vi.mock('../../src/app/payment/actions', () => ({ getPublicTickets: vi.fn(async () => []) }))
vi.mock('../../src/components/payments/EmbeddedCheckout', () => ({
  default: ({ ticketId, addOnTicketId }: { ticketId: string; addOnTicketId?: string }) => (
    <div data-testid="checkout" data-ticket={ticketId} data-addon={addOnTicketId ?? ''} />
  ),
}))

const ticket = (overrides: Partial<Ticket>): Ticket => ({
  _id: 't1', title: 'Activ', type: 'activ', description: 'Bilet', price: 100, features: [],
  enabled: true, category: 'workshop', workshopAccess: true, ...overrides,
})

afterEach(cleanup)

describe('EnhancedTicketSelector', () => {
  it('shows an empty state when no ticket is on sale', () => {
    render(<EnhancedTicketSelector initialTickets={[]} />)
    expect(screen.getByText('Nu există bilete disponibile momentan.')).toHaveAttribute('role', 'status')
  })

  it('marks owned tickets with a link to the tickets page instead of a buy button', () => {
    render(<EnhancedTicketSelector initialTickets={[
      ticket({ _id: 'a', title: 'Activ', type: 'activ', owned: true }),
      ticket({ _id: 'b', title: 'Pasiv', type: 'pasiv' }),
    ]} />)
    const owned = screen.getByRole('heading', { name: 'Activ' }).closest('article')!
    expect(within(owned).getByRole('link', { name: /Deja cumpărat · Vezi biletul/ })).toHaveAttribute('href', '/dashboard/tickets')
    expect(within(owned).queryByRole('button')).toBeNull()
    const other = screen.getByRole('heading', { name: 'Pasiv' }).closest('article')!
    expect(within(other).getByText(/Ai deja un bilet cu acces la workshopuri/)).toBeInTheDocument()
  })

  it('keeps the add-on choice per ticket card', async () => {
    const user = userEvent.setup()
    render(<EnhancedTicketSelector initialTickets={[
      ticket({ _id: 'a', title: 'Activ', type: 'activ' }),
      ticket({ _id: 'b', title: 'Pasiv', type: 'pasiv' }),
      ticket({ _id: 'x', title: 'Extra', type: 'extra', workshopAccess: false, extraWorkshops: 1, price: 30, requiresBaseTicket: true }),
    ]} />)
    const [first, second] = screen.getAllByRole('checkbox')
    await user.click(first)
    expect(first).toBeChecked()
    expect(second).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Cumpără acum · 130 RON' }))
    expect(screen.getByTestId('checkout')).toHaveAttribute('data-addon', 'x')
  })

  it('moves focus to the step heading when the step changes', async () => {
    const user = userEvent.setup()
    render(<EnhancedTicketSelector initialTickets={[ticket({ _id: 'a' })]} />)
    await user.click(screen.getByRole('button', { name: 'Cumpără acum' }))
    expect(screen.getByRole('heading', { name: 'Finalizează plata' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: /Înapoi la selecția biletelor/ }))
    expect(screen.getByRole('heading', { name: 'Alege tipul de bilet' })).toHaveFocus()
  })
})
