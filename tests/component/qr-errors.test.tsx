// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'
import SimpleUserQRCode from '../../src/components/SimpleUserQRCode'
import TicketQRPopover from '../../src/components/TicketQRPopover'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn() } }))

const toDataURL = vi.mocked(QRCode.toDataURL) as unknown as ReturnType<typeof vi.fn>

beforeEach(() => {
  toDataURL.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('SimpleUserQRCode', () => {
  it('shows an error with a retry instead of empty download buttons', async () => {
    toDataURL.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('data:image/png;base64,AAAA')
    render(<SimpleUserQRCode userId="user_1" />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut genera codul QR')
    expect(screen.queryByText('Descarcă')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByText('Descarcă')).toBeInTheDocument()
    expect(toDataURL).toHaveBeenCalledTimes(2)
  })
})

describe('TicketQRPopover', () => {
  it('reports a QR failure inline and keeps the dialog closed', async () => {
    toDataURL.mockRejectedValueOnce(new Error('boom'))
    render(<TicketQRPopover qrPath="/ticket/t1" ticketLabel="Bilet #0001" eventLabel="Bal" title="Bilet" number="0001" />)

    fireEvent.click(screen.getByRole('button', { name: 'Arată la intrare: Bilet #0001' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut genera codul QR')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
