// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BallTicketSelector, { type PublicTicket } from '../../src/components/payments/BallTicketSelector'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('../../src/app/payment/actions', () => ({ getPublicTickets: vi.fn(async () => []) }))
vi.mock('../../src/components/payments/EmbeddedCheckout', () => ({
  default: ({ ticketId, quantity, totalLabel }: { ticketId: string; quantity?: number; totalLabel?: string }) => (
    <div data-testid="checkout" data-ticket={ticketId} data-quantity={quantity ?? 1} data-total={totalLabel ?? ''} />
  ),
}))

const ball = (overrides: Partial<PublicTicket>): PublicTicket => ({
  _id: 'b1', title: 'Bal', type: 'bal', description: 'Seara balului', price: 150, features: [],
  enabled: true, category: 'ball', soldOut: false, requiresBaseTicket: false, owned: false, ...overrides,
})

afterEach(cleanup)

describe('BallTicketSelector', () => {
  it('shows the used allowance as a labelled meter', () => {
    render(<BallTicketSelector ballMaxTicketsPerUser={3} alreadyPurchased={1} initialTickets={[ball({})]} />)
    const meter = screen.getByRole('meter', { name: 'Biletele tale' })
    expect(meter).toHaveAttribute('aria-valuenow', '1')
    expect(meter).toHaveAttribute('aria-valuemax', '3')
    expect(meter).toHaveAttribute('aria-valuetext', 'Ai 1 bilet din 3')
  })

  it('carries the quantity of the chosen ticket into the summary and checkout', async () => {
    const user = userEvent.setup()
    render(<BallTicketSelector ballMaxTicketsPerUser={2} initialTickets={[
      ball({ _id: 'a', title: 'Standard' }),
      ball({ _id: 'b', title: 'VIP', type: 'vip', price: 300 }),
    ]} />)
    expect(screen.getByRole('button', { name: 'Continuă' })).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Standard' }))
    await user.click(screen.getByRole('button', { name: 'Crește cantitatea' }))
    expect(screen.getByRole('button', { name: 'Crește cantitatea' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Continuă · 300 RON' }))
    const checkout = screen.getByTestId('checkout')
    expect(checkout).toHaveAttribute('data-ticket', 'a')
    expect(checkout).toHaveAttribute('data-quantity', '2')
    expect(checkout).toHaveAttribute('data-total', '300 RON')
    expect(screen.getByRole('heading', { name: 'Finalizează plata' })).toHaveFocus()
  })
})
