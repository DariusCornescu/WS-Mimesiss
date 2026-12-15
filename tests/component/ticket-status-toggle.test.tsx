// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TicketStatusToggle from '../../src/components/moderator/TicketStatusToggle'

const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const ticketId = '64b7f0c2a1b2c3d4e5f60718'

function respond(status: 'active' | 'used', used: number, allowed = 1) {
  return new Response(JSON.stringify({ success: true, ticket: { status }, entries: { allowed, used, remaining: allowed - used } }), { status: 200 })
}

beforeEach(() => {
  router.refresh.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('TicketStatusToggle', () => {
  it('does not undo a validation when an admin taps the main button again', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond('used', 1))
    render(<TicketStatusToggle ticketId={ticketId} initialStatus="active" canReactivate large />)

    fireEvent.click(screen.getByRole('button', { name: /Confirmă intrarea/ }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Intrare confirmată'))

    // The button re-renders after the response settles; wait for its final state.
    const main = await screen.findByRole('button', { name: /Folosit/ })
    await waitFor(() => expect(main).toBeDisabled())
    fireEvent.click(main)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ ticketId, status: 'used' })
  })

  it('asks before undoing, and only then sends the undo', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond('active', 0))
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<TicketStatusToggle ticketId={ticketId} initialStatus="used" initialUsed={1} canReactivate large />)

    const undo = screen.getByRole('button', { name: /Anulează validarea/ })
    fireEvent.click(undo)
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(undo)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ ticketId, status: 'active' })
  })

  it('gives moderators no undo control', () => {
    render(<TicketStatusToggle ticketId={ticketId} initialStatus="used" initialUsed={1} large />)
    expect(screen.queryByRole('button', { name: /Anulează/ })).not.toBeInTheDocument()
  })

  it('shows a conflict as a clear error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ error: 'Biletul nu este activ sau a fost deja folosit (validat la 10:05).' }), { status: 409 }))
    render(<TicketStatusToggle ticketId={ticketId} initialStatus="active" large />)
    fireEvent.click(screen.getByRole('button', { name: /Confirmă intrarea/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('validat la 10:05')
  })

  it('counts entries down on a meter for a ticket with several entries', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(respond('active', 2, 3))
    render(<TicketStatusToggle ticketId={ticketId} initialStatus="active" allowed={3} initialUsed={1} large />)
    expect(screen.getByRole('meter', { name: 'Intrări rămase' })).toHaveAttribute('aria-valuenow', '2')

    fireEvent.click(screen.getByRole('button', { name: 'Confirmă intrarea' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Mai rămân 1 din 3')
    expect(screen.getByRole('meter', { name: 'Intrări rămase' })).toHaveAttribute('aria-valuetext', '1 intrare rămasă din 3')
  })
})
