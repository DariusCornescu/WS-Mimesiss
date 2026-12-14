// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import QRScanner from '../../src/components/QRScanner'

const { push, router } = vi.hoisted(() => {
  const push = vi.fn()
  // The App Router hands out a stable router instance; mirror that.
  return { push, router: { push } }
})
vi.mock('next/navigation', () => ({ useRouter: () => router }))
const jsQR = vi.hoisted(() => vi.fn())
vi.mock('jsqr', () => ({ default: jsQR }))
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))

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

let detect: ReturnType<typeof vi.fn>
let detectorsCreated = 0

beforeEach(() => {
  push.mockReset()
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
})

afterEach(() => {
  Reflect.deleteProperty(window, 'BarcodeDetector')
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

function withCamera(getUserMedia: () => Promise<MediaStream>) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(getUserMedia) } })
}

describe('QRScanner', () => {
  it('keeps scanning after an unknown code and opens the next ticket', async () => {
    const { stream } = fakeStream()
    withCamera(async () => stream)
    detect.mockResolvedValueOnce([{ rawValue: 'https://example.com/poster' }])
    render(<QRScanner />)
    await act(async () => {})

    await runFrame()
    expect(await screen.findByText(/Cod QR necunoscut/)).toBeInTheDocument()
    expect(navigator.vibrate).toHaveBeenCalled()

    // The loop is still alive: once the pause is over the next code opens.
    detect.mockResolvedValue([{ rawValue: 'https://asmm.ro/ticket/64b7f0c2a1b2c3d4e5f60718' }])
    clock += 2000
    await runFrame()
    expect(push).toHaveBeenCalledWith('/dashboard/moderator/tickets/64b7f0c2a1b2c3d4e5f60718')
    expect(screen.getAllByText(/Cod citit, se deschide/).length).toBeGreaterThan(0)
    expect(detectorsCreated).toBe(1)
  })

  it('never starts a second detect while one is still running', async () => {
    const { stream } = fakeStream()
    withCamera(async () => stream)
    detect.mockReturnValue(new Promise(() => {}))
    render(<QRScanner />)
    await act(async () => {})

    await runFrame()
    await runFrame()
    await runFrame()
    expect(detect).toHaveBeenCalledTimes(1)
  })

  it('offers a retry and the manual panel when camera permission is denied', async () => {
    const { stream } = fakeStream()
    let calls = 0
    withCamera(async () => {
      calls++
      if (calls === 1) throw Object.assign(new Error('denied'), { name: 'NotAllowedError' })
      return stream
    })
    render(<QRScanner />)

    expect(await screen.findByText(/Accesul la cameră a fost refuzat/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nume sau email' })).toBeInTheDocument()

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

  it('decodes with jsQR on browsers without BarcodeDetector (iOS)', async () => {
    Reflect.deleteProperty(window, 'BarcodeDetector')
    const { stream } = fakeStream()
    withCamera(async () => stream)
    const getImageData = vi.fn((_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn(), getImageData } as unknown as CanvasRenderingContext2D)
    jsQR.mockReturnValue({ data: 'https://asmm.ro/qr/user_2abc' })
    render(<QRScanner />)
    await act(async () => {})

    await runFrame()
    expect(getImageData).toHaveBeenCalledWith(0, 0, 640, 480)
    expect(push).toHaveBeenCalledWith('/dashboard/moderator/attendance/user_2abc')
  })

  it('finds registered participants by name for a personal QR', async () => {
    withCamera(async () => { throw Object.assign(new Error('none'), { name: 'NotFoundError' }) })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ results: [{ id: 'user_1', name: 'Ana Popescu', email: 'ana@example.com' }] }), { status: 200 })
    )
    render(<QRScanner />)
    await screen.findByText(/Nu am găsit nicio cameră/)

    fireEvent.click(screen.getByRole('button', { name: 'Nume sau email' }))
    fireEvent.change(screen.getByLabelText('Numele sau emailul participantului'), { target: { value: 'ana pop' } })
    fireEvent.click(screen.getByRole('button', { name: 'Caută participantul' }))

    fireEvent.click(await screen.findByRole('button', { name: /Ana Popescu/ }))
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/attendance/lookup?q=ana%20pop')
    expect(push).toHaveBeenCalledWith('/dashboard/moderator/attendance/user_1')
  })
})
