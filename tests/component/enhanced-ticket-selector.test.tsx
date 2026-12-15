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
  default: ({ ticketId, addOnTicketId, totalLabel }: { ticketId: string; addOnTicketId?: string; totalLabel?: string }) => (
    <div data-testid="checkout" data-ticket={ticketId} data-addon={addOnTicketId ?? ''} data-total={totalLabel ?? ''} />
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

  it('marks owned tickets with a link to the tickets page instead of a radio', () => {
    render(<EnhancedTicketSelector initialTickets={[
      ticket({ _id: 'a', title: 'Activ', type: 'activ', owned: true }),
      ticket({ _id: 'b', title: 'Pasiv', type: 'pasiv' }),
    ]} />)
    const owned = screen.getByRole('heading', { name: 'Activ' }).closest('article')!
    expect(owned).toHaveAttribute('data-state', 'owned')
    expect(within(owned).getByRole('link', { name: /Deja cumpărat · Vezi biletul/ })).toHaveAttribute('href', '/dashboard/tickets')
    expect(within(owned).queryByRole('radio')).toBeNull()
    expect(within(owned).queryByRole('button')).toBeNull()
    const other = screen.getByRole('heading', { name: 'Pasiv' }).closest('article')!
    expect(within(other).getByText(/Ai deja un bilet cu acces la workshopuri/)).toBeInTheDocument()
  })

  it('offers tickets as a radio group and enables the action only after a choice', async () => {
    const user = userEvent.setup()
    render(<EnhancedTicketSelector initialTickets={[
      ticket({ _id: 'a', title: 'Activ', type: 'activ', price: 250 }),
      ticket({ _id: 'b', title: 'Pasiv', type: 'pasiv', price: 150 }),
    ]} />)
    const group = screen.getByRole('radiogroup', { name: 'Alege biletul' })
    expect(within(group).getAllByRole('radio')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Continuă' })).toBeDisabled()

    // The label is stretched over the card, so a tap on the title picks it.
    await user.click(screen.getByText('Activ'))
    expect(screen.getByRole('radio', { name: 'Activ' })).toBeChecked()
    expect(screen.getByRole('heading', { name: 'Activ' }).closest('article')).toHaveAttribute('data-state', 'checked')
    await user.click(screen.getByRole('button', { name: 'Continuă · 250 RON' }))
    expect(screen.getByTestId('checkout')).toHaveAttribute('data-ticket', 'a')
    expect(screen.getByTestId('checkout')).toHaveAttribute('data-total', '250 RON')
  })

  it('preselects the only ticket on sale and keeps sold-out ones disabled', () => {
    render(<EnhancedTicketSelector initialTickets={[
      ticket({ _id: 'a', title: 'Activ', type: 'activ', price: 250 }),
      ticket({ _id: 'b', title: 'Pasiv', type: 'pasiv', soldOut: true }),
    ]} />)
    expect(screen.getByRole('radio', { name: 'Activ' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Pasiv' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Pasiv' })).toHaveAccessibleDescription(/Epuizat/)
    expect(screen.getByRole('button', { name: 'Continuă · 250 RON' })).toBeEnabled()
  })

  it('keeps the add-on switch per ticket card and picks that card when switched on', async () => {
    const user = userEvent.setup()
    render(<EnhancedTicketSelector initialTickets={[
      ticket({ _id: 'a', title: 'Activ', type: 'activ' }),
      ticket({ _id: 'b', title: 'Pasiv', type: 'pasiv' }),
      ticket({ _id: 'x', title: 'Extra', type: 'extra', workshopAccess: false, extraWorkshops: 1, price: 30, requiresBaseTicket: true }),
    ]} />)
    const [first, second] = screen.getAllByRole('switch')
    await user.click(first)
    expect(first).toBeChecked()
    expect(second).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Activ' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Continuă · 130 RON' }))
    expect(screen.getByTestId('checkout')).toHaveAttribute('data-addon', 'x')
    expect(screen.getByText('Un workshop în plus')).toBeInTheDocument()
  })

  it('moves focus to the step heading when the step changes', async () => {
    const user = userEvent.setup()
    render(<EnhancedTicketSelector initialTickets={[ticket({ _id: 'a' })]} />)
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Bilet')
    await user.click(screen.getByRole('button', { name: 'Continuă · 100 RON' }))
    expect(screen.getByRole('heading', { name: 'Finalizează plata' })).toHaveFocus()
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Plată')
    await user.click(screen.getByRole('button', { name: /Înapoi la bilete/ }))
    expect(screen.getByRole('heading', { name: 'Alege biletul' })).toHaveFocus()
  })
})
