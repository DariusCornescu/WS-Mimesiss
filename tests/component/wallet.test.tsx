// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'
import PassCard from '../../src/components/wallet/PassCard'
import WalletCarousel from '../../src/components/wallet/WalletCarousel'
import { attendancePass, ticketPass, type WalletPass } from '../../src/lib/wallet'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn() } }))

const toDataURL = vi.mocked(QRCode.toDataURL) as unknown as ReturnType<typeof vi.fn>

// jsdom implements neither modal dialogs nor the Screen Wake Lock API.
const originalShowModal = HTMLDialogElement.prototype.showModal
const originalClose = HTMLDialogElement.prototype.close
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }
  toDataURL.mockReset()
  toDataURL.mockResolvedValue('data:image/png;base64,AAAA')
})
afterEach(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal
  HTMLDialogElement.prototype.close = originalClose
  Reflect.deleteProperty(navigator, 'wakeLock')
})

function stubWakeLock() {
  const release = vi.fn(async () => {})
  const sentinel = { released: false, release }
  const request = vi.fn(async () => sentinel)
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
  return { request, release }
}

const pass = (overrides: Partial<WalletPass> = {}): WalletPass => ({
  ...ticketPass({ _id: 't1', ticketNumber: 7, ticketTitle: 'Bilet bal', category: 'ball', status: 'active' }, { holder: 'Ana Pop', eventLabel: 'Balul bobocilor' }),
  ...overrides,
})

describe('PassCard', () => {
  it('shows holder, ticket number, a success status and one primary action', () => {
    render(<PassCard pass={pass()} />)
    const card = screen.getByRole('article', { name: 'Bilet bal #0007' })
    expect(within(card).getByText('Ana Pop')).toBeInTheDocument()
    expect(within(card).getByText('#0007')).toBeInTheDocument()
    expect(within(card).getByText('Valabil')).toHaveAttribute('data-status', 'valid')
    expect(within(card).getByRole('button', { name: 'Arată la intrare: Bilet bal #0007' })).toHaveAttribute('aria-haspopup', 'dialog')
  })

  it('never offers a QR for a cancelled ticket', () => {
    render(<PassCard pass={pass({ status: 'cancelled' })} />)
    expect(screen.getByText('Anulat')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/nu mai este valabil la intrare/)).toBeInTheDocument()
  })

  it('labels the attendance code for workshops', () => {
    render(<PassCard pass={attendancePass('user_1', 'Ana Pop')} />)
    expect(screen.getByRole('button', { name: 'Arată la workshop: Codul tău de prezență' })).toBeInTheDocument()
  })
})

describe('entry view', () => {
  it('opens full screen with the QR on white, keeps the screen on, and returns focus on close', async () => {
    const { request, release } = stubWakeLock()
    const user = userEvent.setup()
    render(<PassCard pass={pass()} />)
    const trigger = screen.getByRole('button', { name: /Arată la intrare/ })

    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: 'Bilet bal' })
    expect(toDataURL).toHaveBeenCalledWith(expect.stringMatching(/\/ticket\/t1$/), expect.objectContaining({ color: expect.objectContaining({ light: '#FFFFFF' }) }))
    expect(within(dialog).getByRole('img', { name: 'Cod QR pentru biletul #0007' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Închide codul' })).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')
    expect(request).toHaveBeenCalledWith('screen')
    expect(await within(dialog).findByText(/Ecranul rămâne aprins/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Închide codul' }))
    expect(dialog).not.toHaveAttribute('open')
    expect(release).toHaveBeenCalled()
    expect(trigger).toHaveFocus()
    expect(document.body.style.overflow).toBe('')
  })

  it('closes on Escape and still works without the Wake Lock API', async () => {
    const user = userEvent.setup()
    render(<PassCard pass={pass()} />)
    await user.click(screen.getByRole('button', { name: /Arată la intrare/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Mărește luminozitatea/)).toBeInTheDocument()
    expect(within(dialog).queryByText(/Ecranul rămâne aprins/)).not.toBeInTheDocument()

    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(dialog).not.toHaveAttribute('open')
  })
})

describe('WalletCarousel', () => {
  it('announces the position and moves with the previous and next buttons', async () => {
    const user = userEvent.setup()
    render(
      <WalletCarousel label="Biletele tale">
        <div>Primul</div>
        <div>Al doilea</div>
        <div>Al treilea</div>
      </WalletCarousel>,
    )
    const region = screen.getByRole('region', { name: 'Biletele tale' })
    expect(region).toHaveAttribute('aria-roledescription', 'carusel')
    expect(screen.getAllByRole('group').map(group => group.getAttribute('aria-label'))).toEqual(['Bilet 1 din 3', 'Bilet 2 din 3', 'Bilet 3 din 3'])
    expect(screen.getByText('Bilet 1 din 3', { selector: 'p' })).toHaveAttribute('aria-live', 'polite')

    const previous = screen.getByRole('button', { name: 'Biletul anterior' })
    expect(previous).toHaveAttribute('aria-disabled', 'true')
    await user.click(screen.getByRole('button', { name: 'Biletul următor' }))
    await user.click(screen.getByRole('button', { name: 'Biletul următor' }))
    expect(screen.getByText('Bilet 3 din 3', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Biletul următor' })).toHaveAttribute('aria-disabled', 'true')

    await user.click(previous)
    expect(screen.getByText('Bilet 2 din 3', { selector: 'p' })).toBeInTheDocument()
  })

  it('follows keyboard focus into a slide', async () => {
    render(
      <WalletCarousel label="Biletele tale">
        <button type="button">Unu</button>
        <button type="button">Doi</button>
      </WalletCarousel>,
    )
    await act(async () => { screen.getByRole('button', { name: 'Doi' }).focus() })
    expect(screen.getByText('Bilet 2 din 2', { selector: 'p' })).toBeInTheDocument()
  })
})
