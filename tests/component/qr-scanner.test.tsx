// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import QRScanner from '../../src/components/QRScanner'

const jsQR = vi.hoisted(() => vi.fn())
vi.mock('jsqr', () => ({ default: jsQR }))
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))

// jsdom has no <dialog> methods; the Sheet only needs them to exist.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open') }
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})

// Frames are driven by hand: each call to runFrame() advances the clock past
// the throttle and runs the pending animation frame.
let frame: FrameRequestCallback | null = null
let clock = 0
async function runFrame() {
  clock += 200
  const callback = frame
  frame = null
  await act(async () => {
    callback?.(clock)
    await Promise.resolve()
    await Promise.resolve()
  })
}

function fakeStream() {
  const stop = vi.fn()
  return { stream: { getTracks: () => [{ stop }] } as unknown as MediaStream, stop }
}

const TICKET_ID = '64b7f0c2a1b2c3d4e5f60718'
const TICKET_URL = `https://asmm.ro/ticket/${TICKET_ID}`

function ticket(overrides: Record<string, unknown> = {}) {
  return {
    ticketId: TICKET_ID,
    ticketNumber: 42,
    ticketTitle: 'Congres MIMESISS',
    status: 'active',
    category: 'congres',
    owner: { name: 'Ana Popescu', email: 'ana@example.com' },
    workshops: null,
    entries: { allowed: 1, used: 0, remaining: 1, extraWorkshops: 0 },
    ...overrides,
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

let detect: ReturnType<typeof vi.fn>
let detectorsCreated = 0

beforeEach(() => {
  frame = null
  clock = 0
  detectorsCreated = 0
  detect = vi.fn()
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => { frame = callback; return 1 })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => { frame = null })
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  Object.defineProperty(window, 'BarcodeDetector', {
    configurable: true,
    value: class { constructor() { detectorsCreated++ } detect = detect },
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: () => Promise.resolve() })
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { configurable: true, get: () => 4 })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 640 })
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 480 })
  Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vi.fn() })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'BarcodeDetector')
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

function withCamera(getUserMedia: () => Promise<MediaStream>) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(getUserMedia) } })
}

async function startScanning(props: ComponentProps<typeof QRScanner> = {}) {
  const { stream } = fakeStream()
  withCamera(async () => stream)
  const utils = render(<QRScanner {...props} />)
  await act(async () => {})
  return utils
}

describe('QRScanner', () => {
  it('keeps scanning after an unknown code and opens the next ticket in place', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(ticket()))
    detect.mockResolvedValueOnce([{ rawValue: 'https://example.com/poster' }])
    await startScanning()

    await runFrame()
    expect(await screen.findByText(/Cod QR necunoscut/)).toBeInTheDocument()
    expect(navigator.vibrate).toHaveBeenCalled()

    // The loop is still alive: once the pause is over the next code is read.
    detect.mockResolvedValue([{ rawValue: TICKET_URL }])
    clock += 2000
    await runFrame()
    expect(fetchMock).toHaveBeenCalledWith(`/api/admin/tickets/lookup?id=${TICKET_ID}`)

    const panel = await screen.findByRole('region', { name: /Bilet valid: Ana Popescu/ })
    expect(panel).toHaveAttribute('data-tone', 'success')
    expect(within(panel).getByText('#0042')).toBeInTheDocument()
    expect(within(panel).getByRole('heading', { name: /Ana Popescu/ })).toHaveFocus()
    expect(detectorsCreated).toBe(1)
  })

  it('does not read another code while a result is open', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(ticket()))
    detect.mockResolvedValue([{ rawValue: TICKET_URL }])
    await startScanning()

    await runFrame()
    await screen.findByRole('region', { name: /Bilet valid/ })
    await runFrame()
    await runFrame()
    expect(detect).toHaveBeenCalledTimes(1)
  })

  it('confirms the entry, counts it and returns to a live camera', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(ticket({ workshops: '3 workshopuri', entries: { allowed: 3, used: 1, remaining: 2, extraWorkshops: 0 } })))
      .mockResolvedValueOnce(json({ success: true, ticket: { status: 'active' }, entries: { allowed: 3, used: 2, remaining: 1, extraWorkshops: 0 } }))
    detect.mockResolvedValueOnce([{ rawValue: TICKET_URL }]).mockResolvedValue([])
    await startScanning({ todayCount: 7 })
    expect(screen.getByText('7')).toBeInTheDocument()

    await runFrame()
    const panel = await screen.findByRole('region', { name: /Bilet valid/ })
    const meter = within(panel).getByRole('meter', { name: 'Intrări rămase' })
    expect(meter).toHaveAttribute('aria-valuenow', '2')
    expect(meter).toHaveAttribute('aria-valuetext', '2 intrări rămase din 3')

    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Confirmă intrarea' })) })
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ ticketId: TICKET_ID, status: 'used' })
    expect(screen.queryByRole('region', { name: /Bilet valid/ })).not.toBeInTheDocument()
    expect(screen.getByText('Intrare confirmată: Ana Popescu. Mai rămân 1 din 3.')).toBeInTheDocument()
    expect(screen.getByText('8')).toBeInTheDocument()

    // Scanning resumes for the next person.
    detect.mockClear()
    await runFrame()
    expect(detect).toHaveBeenCalledTimes(1)
  })

  it('ignores the same code for a moment after the result is closed', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(ticket()))
    detect.mockResolvedValue([{ rawValue: TICKET_URL }])
    await startScanning()

    await runFrame()
    fireEvent.click(await screen.findByRole('button', { name: 'Închide și scanează următorul' }))
    await runFrame()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    clock += 3000
    await runFrame()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('warns when the ticket was already used and shows the last validation', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(ticket({
      status: 'used',
      usedAt: '2020-12-12T08:05:00.000Z',
      entries: { allowed: 1, used: 1, remaining: 0, extraWorkshops: 0 },
    })))
    detect.mockResolvedValue([{ rawValue: TICKET_URL }])
    await startScanning()

    await runFrame()
    const panel = await screen.findByRole('region', { name: /Deja folosit/ })
    expect(panel).toHaveAttribute('data-tone', 'warning')
    expect(panel).toHaveTextContent('Ultima validare: 12 dec. la 10:05')
    expect(within(panel).queryByRole('button', { name: 'Confirmă intrarea' })).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Scanează următorul' })).toBeInTheDocument()
  })

  it('marks a cancelled ticket as not valid', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(ticket({ status: 'cancelled' })))
    detect.mockResolvedValue([{ rawValue: TICKET_URL }])
    await startScanning()

    await runFrame()
    const panel = await screen.findByRole('region', { name: /Bilet anulat/ })
    expect(panel).toHaveAttribute('data-tone', 'destructive')
    expect(within(panel).queryByRole('button', { name: 'Confirmă intrarea' })).not.toBeInTheDocument()
  })

  it('switches to the warning state when another door confirmed first', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json(ticket()))
      .mockResolvedValueOnce(json({
        error: 'Biletul nu este activ sau a fost deja folosit (validat la 10:05).',
        ticket: { status: 'used', usedAt: '2020-12-12T08:05:00.000Z' },
        entries: { allowed: 1, used: 1, remaining: 0, extraWorkshops: 0 },
      }, 409))
    detect.mockResolvedValue([{ rawValue: TICKET_URL }])
    await startScanning()

    await runFrame()
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Confirmă intrarea' })) })
    expect(screen.getByRole('alert')).toHaveTextContent('validat la 10:05')
    expect(screen.getByRole('region', { name: /Deja folosit/ })).toHaveAttribute('data-tone', 'warning')
  })

  it('opens a personal code as a person result without leaving the scanner', async () => {
    Reflect.deleteProperty(window, 'BarcodeDetector')
    const getImageData = vi.fn((_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn(), getImageData } as unknown as CanvasRenderingContext2D)
    jsQR.mockReturnValue({ data: 'https://asmm.ro/qr/user_2abc' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ user: { id: 'user_2abc', firstName: 'Ion', lastName: 'Ionescu', email: 'ion@example.com' }, registrations: [] }))
    await startScanning()

    // iOS has no BarcodeDetector: frames are decoded with jsQR.
    await runFrame()
    expect(getImageData).toHaveBeenCalledWith(0, 0, 640, 480)
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/attendance/user_2abc')
    const panel = await screen.findByRole('region', { name: /Cod personal: Ion Ionescu/ })
    expect(within(panel).getByRole('link', { name: 'Confirmă prezența' })).toHaveAttribute('href', '/dashboard/moderator/attendance/user_2abc')
  })

  it('offers a retry and manual entry when camera permission is denied', async () => {
    const { stream } = fakeStream()
    let calls = 0
    withCamera(async () => {
      calls++
      if (calls === 1) throw Object.assign(new Error('denied'), { name: 'NotAllowedError' })
      return stream
    })
    render(<QRScanner />)

    expect(await screen.findByText(/Accesul la cameră a fost refuzat/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Introdu numărul' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Caută după nume' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reîncearcă camera' }))
    await act(async () => {})
    expect(calls).toBe(2)
    expect(screen.queryByText(/Accesul la cameră a fost refuzat/)).not.toBeInTheDocument()
  })

  it('stops the camera when the scanner closes before it started', async () => {
    const { stream, stop } = fakeStream()
    let resolve: (value: MediaStream) => void = () => {}
    withCamera(() => new Promise((r) => { resolve = r }))
    const { unmount } = render(<QRScanner />)
    await act(async () => {})

    unmount()
    await act(async () => { resolve(stream) })
    expect(stop).toHaveBeenCalled()
  })

  it('finds a ticket by its number and links the field to its error', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ error: 'Bilet negăsit' }, 404))
      .mockResolvedValueOnce(json(ticket()))
    await startScanning()

    fireEvent.click(screen.getByRole('button', { name: 'Introdu numărul' }))
    const field = screen.getByLabelText('Numărul biletului')
    expect(field).toHaveAttribute('inputmode', 'numeric')

    fireEvent.change(field, { target: { value: '99' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Caută biletul' })) })
    const error = screen.getByText('Nu există biletul #0099.')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field.getAttribute('aria-describedby')).toContain(error.id)

    fireEvent.change(field, { target: { value: '42' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Caută biletul' })) })
    expect(fetchMock).toHaveBeenLastCalledWith('/api/admin/tickets/lookup?number=42')
    expect(screen.getByRole('region', { name: /Bilet valid: Ana Popescu/ })).toBeInTheDocument()
  })

  it('finds registered participants by name for a personal QR', async () => {
    withCamera(async () => { throw Object.assign(new Error('none'), { name: 'NotFoundError' }) })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ results: [{ id: 'user_1', name: 'Ana Popescu', email: 'ana@example.com' }] })
    )
    render(<QRScanner />)
    await screen.findByText(/Nu am găsit nicio cameră/)

    fireEvent.click(screen.getByRole('button', { name: 'Caută după nume' }))
    fireEvent.change(screen.getByLabelText('Nume sau email'), { target: { value: 'ana pop' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Caută participantul' })) })

    expect(fetchMock).toHaveBeenCalledWith('/api/admin/attendance/lookup?q=ana%20pop')
    expect(screen.getByRole('link', { name: /Ana Popescu/ })).toHaveAttribute('href', '/dashboard/moderator/attendance/user_1')
  })
})
