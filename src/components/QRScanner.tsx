'use client'

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { FaArrowLeft, FaCheck, FaExclamation, FaTimes } from 'react-icons/fa'
import Sheet from '@/components/ui/Sheet'
import EntriesMeter from '@/components/moderator/EntriesMeter'
import {
  TONE_CLASSES,
  TONE_LABEL,
  describeLastValidation,
  formatTicketNumber,
  isTodayInBucharest,
  ticketTone,
  type TicketStatus,
  type TicketTone,
} from '@/components/moderator/ticket-state'
import {
  SCAN_INTERVAL_MS,
  UNKNOWN_CODE_PAUSE_MS,
  cameraErrorMessage,
  parseScan,
  vibrate,
  type ScannedCode,
} from '@/lib/scan-target'
import styles from './QRScanner.module.css'

interface TicketLookup {
  ticketId: string
  ticketNumber: number
  ticketTitle: string
  status: TicketStatus
  category: string
  usedAt?: string
  owner: { name: string; email: string | null }
  /** "3 workshopuri (include 1 suplimentar)"; null for a ticket without workshop access. */
  workshops?: string | null
  entries?: { allowed: number; used: number; remaining: number; extraWorkshops: number }
}

interface PersonResult {
  id: string
  name: string
  email: string | null
}

/** What the panel over the camera is showing. */
type ScanResult =
  | { kind: 'loading' }
  | { kind: 'ticket'; ticket: TicketLookup }
  | { kind: 'person'; person: PersonResult }
  | { kind: 'missing'; title: string; message: string }

/**
 * BarcodeDetector is not in lib.dom yet, and is missing in Safari, every iOS
 * browser and Firefox. Where it is absent the scanner decodes frames with
 * jsQR, which is only downloaded on those browsers.
 */
interface DetectedBarcode {
  rawValue: string
}

type BarcodeDetectorCtor = new (options: { formats: string[] }) => {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>
}

function getBarcodeDetector(): BarcodeDetectorCtor | null {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null
  return (window as unknown as { BarcodeDetector: BarcodeDetectorCtor }).BarcodeDetector
}

/** Frames handed to jsQR are scaled down to this width to keep decoding cheap. */
const FALLBACK_FRAME_WIDTH = 640

/** After a result is closed, the same code is ignored this long so it does not reopen at once. */
const SAME_CODE_COOLDOWN_MS = 2500

/** How long the confirmation line stays over the camera. */
const CONFIRMATION_MS = 4000

type Decoder = (video: HTMLVideoElement) => Promise<string | null>

async function createDecoder(canvas: HTMLCanvasElement): Promise<Decoder> {
  const Detector = getBarcodeDetector()
  if (Detector) {
    // One detector for the whole session, fed the video element directly.
    const detector = new Detector({ formats: ['qr_code'] })
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null
  }

  const { default: jsQR } = await import('jsqr')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  return async (video) => {
    const scale = Math.min(1, FALLBACK_FRAME_WIDTH / video.videoWidth)
    const width = Math.max(1, Math.round(video.videoWidth * scale))
    const height = Math.max(1, Math.round(video.videoHeight * scale))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    ctx.drawImage(video, 0, 0, width, height)
    const { data } = ctx.getImageData(0, 0, width, height)
    return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data ?? null
  }
}

type CameraState = 'starting' | 'scanning' | 'failed'

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return await res.json()
  } catch {
    return {}
  }
}

function isTicket(data: Record<string, unknown>): data is Record<string, unknown> & TicketLookup {
  return typeof data.ticketId === 'string' && typeof data.owner === 'object' && data.owner !== null
}

const attendanceHref = (id: string) => `/dashboard/moderator/attendance/${encodeURIComponent(id)}`

interface QRScannerProps {
  /** Tickets validated today when the page loaded; null hides the counter. */
  todayCount?: number | null
}

/**
 * Door scanner. The camera fills the screen; a read code opens a colour-coded
 * result panel over it instead of leaving the page, and closing the panel
 * returns to a live camera for the next person.
 */
export default function QRScanner({ todayCount = null }: QRScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [camera, setCamera] = useState<CameraState>('starting')
  const [cameraAttempt, setCameraAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<string | null>(null)
  const [count, setCount] = useState<number | null>(todayCount)

  const [result, setResult] = useState<ScanResult | null>(null)
  const [resultKey, setResultKey] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [resultError, setResultError] = useState<string | null>(null)

  const [sheet, setSheet] = useState<'number' | 'name' | null>(null)
  const [ticketNumber, setTicketNumber] = useState('')
  const [numberError, setNumberError] = useState<string | null>(null)
  const [personQuery, setPersonQuery] = useState('')
  const [personError, setPersonError] = useState<string | null>(null)
  const [people, setPeople] = useState<PersonResult[] | null>(null)
  const [searching, setSearching] = useState(false)

  // Read by the scan loop, which lives outside React's render cycle.
  const pausedRef = useRef(false)
  const cooldownRef = useRef<{ raw: string; until: number } | null>(null)
  const lastRawRef = useRef<string | null>(null)
  const onCodeRef = useRef<(code: ScannedCode) => void>(() => {})
  const headingRef = useRef<HTMLHeadingElement>(null)
  const numberButtonRef = useRef<HTMLButtonElement>(null)
  const requestRef = useRef(0)
  const restoreFocusRef = useRef(false)

  const numberFieldId = useId()
  const nameFieldId = useId()
  const numberFormId = useId()
  const nameFormId = useId()
  const resultHeadingId = useId()

  useEffect(() => {
    pausedRef.current = result !== null || sheet !== null
  }, [result, sheet])

  // Opens the result panel for a code and loads what it points to.
  const openCode = useCallback(async (code: ScannedCode) => {
    const request = ++requestRef.current
    setResultError(null)
    setConfirmation(null)
    setResult({ kind: 'loading' })
    setResultKey(k => k + 1)
    try {
      if (code.kind === 'ticket') {
        const res = await fetch(`/api/admin/tickets/lookup?id=${encodeURIComponent(code.id)}`)
        const data = await readJson(res)
        if (request !== requestRef.current) return
        if (res.ok && isTicket(data)) {
          setResult({ kind: 'ticket', ticket: data })
        } else {
          vibrate([120, 80, 120])
          setResult({
            kind: 'missing',
            title: res.status === 404 ? 'Bilet negăsit' : 'Biletul nu a putut fi verificat',
            message: res.status === 404
              ? 'Codul nu corespunde niciunui bilet emis. Cereți participantului biletul din cont.'
              : String(data.error || 'Încercați din nou sau introduceți numărul biletului.'),
          })
        }
        return
      }
      const res = await fetch(`/api/admin/attendance/${encodeURIComponent(code.id)}`)
      const data = await readJson(res)
      if (request !== requestRef.current) return
      if (res.ok) {
        const user = (data.user ?? {}) as { id?: string; firstName?: string; lastName?: string; email?: string }
        const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || code.id
        setResult({ kind: 'person', person: { id: code.id, name, email: user.email ?? null } })
      } else {
        vibrate([120, 80, 120])
        setResult({
          kind: 'missing',
          title: res.status === 404 ? 'Participant negăsit' : 'Codul nu a putut fi verificat',
          message: res.status === 404
            ? 'Codul personal nu corespunde niciunui cont. Căutați participantul după nume.'
            : 'Încercați din nou sau căutați participantul după nume.',
        })
      }
    } catch {
      if (request !== requestRef.current) return
      setResult({ kind: 'missing', title: 'Fără conexiune', message: 'Verificați internetul și scanați din nou.' })
    }
  }, [])

  useEffect(() => {
    onCodeRef.current = openCode
  }, [openCode])

  useEffect(() => {
    // Set by cleanup: a getUserMedia call that resolves after the scanner
    // has gone away must stop its stream instead of keeping the camera on.
    let cancelled = false
    let stream: MediaStream | null = null
    let animationId = 0
    let busy = false
    let lastAttempt = 0
    let ignoreUntil = 0
    let detectErrorReported = false
    let noticeTimer: ReturnType<typeof setTimeout> | undefined

    function fail(message: string) {
      setCamera('failed')
      setError(message)
    }

    function handleCode(raw: string) {
      const cooldown = cooldownRef.current
      if (cooldown && cooldown.raw === raw && performance.now() < cooldown.until) return
      const code = parseScan(raw)
      if (code) {
        vibrate(60)
        setNotice(null)
        lastRawRef.current = raw
        // Pause at once: the next frame must not open a second result.
        pausedRef.current = true
        onCodeRef.current(code)
        return
      }
      // Unknown code: say so, then keep scanning after a short pause.
      vibrate([30, 60, 30])
      ignoreUntil = performance.now() + UNKNOWN_CODE_PAUSE_MS
      setNotice('Cod QR necunoscut. Scanați biletul emis sau codul personal al participantului.')
      clearTimeout(noticeTimer)
      noticeTimer = setTimeout(() => { if (!cancelled) setNotice(null) }, UNKNOWN_CODE_PAUSE_MS)
    }

    function loop(decode: Decoder) {
      const tick = (now: number) => {
        if (cancelled) return
        animationId = requestAnimationFrame(tick)
        const video = videoRef.current
        if (!video || busy || pausedRef.current || now < ignoreUntil || now - lastAttempt < SCAN_INTERVAL_MS) return
        if (video.readyState < video.HAVE_CURRENT_DATA || !video.videoWidth) return
        lastAttempt = now
        busy = true
        decode(video)
          .then((raw) => { if (raw && !cancelled && !pausedRef.current) handleCode(raw) })
          .catch((err: unknown) => {
            // Runs several times a second, so only surface the first failure.
            if (detectErrorReported || cancelled) return
            detectErrorReported = true
            console.error('QR detection error:', err)
            setError('Scanarea automată are probleme. Introduceți numărul sau căutați după nume.')
          })
          .finally(() => { busy = false })
      }
      animationId = requestAnimationFrame(tick)
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail('Camera nu este disponibilă în acest browser. Introduceți numărul sau căutați după nume.')
        return
      }

      let decode: Decoder
      try {
        decode = await createDecoder(canvasRef.current ?? document.createElement('canvas'))
      } catch (err) {
        console.error('QR decoder error:', err)
        if (!cancelled) fail('Scanarea automată nu a putut porni. Introduceți numărul sau căutați după nume.')
        return
      }
      if (cancelled) return

      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      } catch (err) {
        const name = (err as { name?: string })?.name
        // A refused or missing camera is an expected state with its own UI.
        if (name === 'NotAllowedError' || name === 'NotFoundError') console.warn('Camera unavailable:', name)
        else console.error('Camera error:', err)
        if (!cancelled) fail(cameraErrorMessage(name))
        return
      }
      if (cancelled) {
        stream.getTracks().forEach(t => t.stop())
        stream = null
        return
      }

      const video = videoRef.current
      if (!video) {
        stream.getTracks().forEach(t => t.stop())
        stream = null
        return
      }
      video.srcObject = stream
      try {
        await video.play()
      } catch (err) {
        // Autoplay of a muted inline video is allowed everywhere we target;
        // a rejection here is usually the element being torn down.
        if (cancelled) return
        console.error('Video play error:', err)
      }
      if (cancelled) return
      setCamera('scanning')
      loop(decode)
    }

    start()

    return () => {
      cancelled = true
      cancelAnimationFrame(animationId)
      clearTimeout(noticeTimer)
      stream?.getTracks().forEach(t => t.stop())
      stream = null
    }
  }, [cameraAttempt])

  // A new result moves focus to its heading so screen readers hear it first.
  useEffect(() => {
    if (result && result.kind !== 'loading') headingRef.current?.focus({ preventScroll: true })
    // Only a new result or the end of loading moves focus, not later updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultKey, result?.kind])

  // Runs once the panel is gone and the controls under it are no longer inert.
  useEffect(() => {
    if (result || !restoreFocusRef.current) return
    restoreFocusRef.current = false
    numberButtonRef.current?.focus({ preventScroll: true })
  }, [result])

  useEffect(() => {
    if (!confirmation) return
    const timer = setTimeout(() => setConfirmation(null), CONFIRMATION_MS)
    return () => clearTimeout(timer)
  }, [confirmation])

  const retryCamera = () => {
    setError(null)
    setCamera('starting')
    setCameraAttempt(n => n + 1)
  }

  const dismiss = useCallback(() => {
    requestRef.current++
    const raw = lastRawRef.current
    if (raw) cooldownRef.current = { raw, until: performance.now() + SAME_CODE_COOLDOWN_MS }
    lastRawRef.current = null
    setResult(null)
    setResultError(null)
    setConfirming(false)
    // The panel held focus; hand it back to the controls under it.
    restoreFocusRef.current = true
  }, [])

  const confirmEntry = async (ticket: TicketLookup) => {
    setConfirming(true)
    setResultError(null)
    try {
      const res = await fetch('/api/admin/tickets/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId: ticket.ticketId, status: 'used' }),
      })
      const data = await readJson(res) as {
        error?: string
        ticket?: { status?: TicketStatus; usedAt?: string }
        entries?: { allowed: number; used: number; remaining: number; extraWorkshops: number }
      }
      if (!res.ok) {
        vibrate([120, 80, 120])
        // A conflict carries the ticket as it is now: show that state.
        if (data.ticket && data.entries) {
          setResult({
            kind: 'ticket',
            ticket: {
              ...ticket,
              status: data.ticket.status ?? ticket.status,
              usedAt: data.ticket.usedAt ?? ticket.usedAt,
              entries: data.entries,
            },
          })
        }
        setResultError(data.error || 'Nu am putut confirma intrarea.')
        setConfirming(false)
        return
      }
      vibrate(80)
      if (!isTodayInBucharest(ticket.usedAt)) setCount(c => (c === null ? c : c + 1))
      const allowed = data.entries?.allowed ?? ticket.entries?.allowed ?? 1
      const left = data.entries ? Math.max(0, data.entries.allowed - data.entries.used) : 0
      setConfirmation(
        allowed > 1
          ? `Intrare confirmată: ${ticket.owner.name}. Mai rămân ${left} din ${allowed}.`
          : `Intrare confirmată: ${ticket.owner.name}.`,
      )
      dismiss()
    } catch {
      vibrate([120, 80, 120])
      setResultError('Fără conexiune. Încercați din nou.')
      setConfirming(false)
    }
  }

  const openSheet = (next: 'number' | 'name') => {
    setNumberError(null)
    setPersonError(null)
    setSheet(next)
  }

  const handleNumberSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const num = ticketNumber.trim().replace(/^#/, '')
    if (!/^\d{1,9}$/.test(num) || Number(num) < 1) {
      setNumberError('Introduceți numărul de pe bilet, de exemplu 42.')
      return
    }
    setSearching(true)
    setNumberError(null)
    try {
      const res = await fetch(`/api/admin/tickets/lookup?number=${encodeURIComponent(num)}`)
      const data = await readJson(res)
      if (!res.ok || !isTicket(data)) {
        setNumberError(res.status === 404 ? `Nu există biletul ${formatTicketNumber(Number(num))}.` : String(data.error || 'Eroare necunoscută'))
        return
      }
      setSheet(null)
      setTicketNumber('')
      requestRef.current++
      lastRawRef.current = null
      setResultError(null)
      setConfirmation(null)
      setResult({ kind: 'ticket', ticket: data })
      setResultKey(k => k + 1)
    } catch {
      setNumberError('Fără conexiune. Încercați din nou.')
    } finally {
      setSearching(false)
    }
  }

  const handlePersonSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const q = personQuery.trim()
    if (q.length < 3) {
      setPersonError('Introduceți cel puțin 3 caractere din nume sau email.')
      return
    }
    setSearching(true)
    setPersonError(null)
    setPeople(null)
    try {
      const res = await fetch(`/api/admin/attendance/lookup?q=${encodeURIComponent(q)}`)
      const data = await readJson(res)
      if (!res.ok) {
        setPersonError(String(data.error || 'Eroare necunoscută'))
      } else {
        setPeople((data.results as PersonResult[] | undefined) ?? [])
      }
    } catch {
      setPersonError('Fără conexiune. Încercați din nou.')
    } finally {
      setSearching(false)
    }
  }

  const liveMessage = (camera === 'failed' ? null : error) ?? notice ?? confirmation
    ?? (camera === 'scanning' ? 'Încadrați codul QR în chenar' : camera === 'starting' ? 'Se pornește camera…' : null)
  const liveTone = error || notice ? 'text-destructive' : confirmation ? 'text-success' : 'text-foreground'

  return (
    <div className="fixed inset-0 z-[55] flex flex-col bg-background text-foreground">
      <header className="flex flex-shrink-0 items-center gap-1 border-b border-border bg-background px-2 pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 w-full items-center gap-1">
          <Link href="/dashboard/moderator" className="btn-icon" aria-label="Înapoi la panoul moderatorului">
            <FaArrowLeft aria-hidden="true" />
          </Link>
          <h1 className="flex-1 text-lg font-semibold tracking-tight">Scanează</h1>
          {count !== null && (
            <p className="pr-2 text-sm text-muted-foreground" aria-live="polite">
              <span className="font-semibold tabular-nums text-foreground">{count}</span> validate azi
            </p>
          )}
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover"
          playsInline
          muted
          aria-label="Imaginea camerei"
        />
        <canvas ref={canvasRef} className="hidden" />

        {camera !== 'failed' && (
          <div className={styles.viewfinder} data-state={result ? 'read' : 'live'} aria-hidden="true">
            <span className={styles.corner} data-corner="tl" />
            <span className={styles.corner} data-corner="tr" />
            <span className={styles.corner} data-corner="bl" />
            <span className={styles.corner} data-corner="br" />
          </div>
        )}

        {camera === 'starting' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
            <span className="h-8 w-8 rounded-full border-2 border-foreground border-r-transparent motion-safe:animate-spin" aria-hidden="true" />
          </div>
        )}

        {camera === 'failed' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background p-6">
            <div className="max-w-sm space-y-4 text-center">
              <p className="text-base font-semibold">Camera nu pornește</p>
              {error && <p role="alert" className="text-sm text-muted-foreground">{error}</p>}
              <button type="button" onClick={retryCamera} className="btn-secondary w-full">
                Reîncearcă camera
              </button>
            </div>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 flex justify-center px-4 pb-4">
          <p
            aria-live="polite"
            className={`max-w-md rounded-lg border border-border bg-background/90 px-4 py-2.5 text-center text-sm font-medium ${liveTone} ${liveMessage ? '' : 'sr-only'}`}
          >
            {liveMessage}
          </p>
        </div>
      </div>

      <div
        className="relative flex-shrink-0 border-t border-border bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
        inert={result !== null}
      >
        <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
          <button ref={numberButtonRef} type="button" onClick={() => openSheet('number')} className="btn-secondary px-3">
            Introdu numărul
          </button>
          <button type="button" onClick={() => openSheet('name')} className="btn-secondary px-3">
            Caută după nume
          </button>
        </div>
      </div>

      {result && (
        <ResultPanel
          result={result}
          headingId={resultHeadingId}
          headingRef={headingRef}
          confirming={confirming}
          error={resultError}
          onConfirm={confirmEntry}
          onDismiss={dismiss}
        />
      )}

      <Sheet
        open={sheet === 'number'}
        onClose={() => setSheet(null)}
        title="Introdu numărul biletului"
        footer={(
          <button type="submit" form={numberFormId} className="btn-primary w-full" disabled={searching} aria-busy={searching}>
            {searching ? 'Se caută…' : 'Caută biletul'}
          </button>
        )}
      >
        <form id={numberFormId} onSubmit={handleNumberSubmit} noValidate>
          <label htmlFor={numberFieldId} className="mb-1.5 block text-sm font-medium">Numărul biletului</label>
          <input
            id={numberFieldId}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            enterKeyHint="search"
            value={ticketNumber}
            onChange={(e) => { setTicketNumber(e.target.value); setNumberError(null) }}
            placeholder="ex. 42"
            aria-describedby={`${numberFieldId}-description${numberError ? ` ${numberFieldId}-error` : ''}`}
            aria-invalid={numberError ? true : undefined}
            className="field font-mono tabular-nums"
          />
          <p id={`${numberFieldId}-description`} className="mt-1.5 text-sm text-muted-foreground">
            Numărul tipărit pe bilet, fără zerourile din față.
          </p>
          {numberError && (
            <p id={`${numberFieldId}-error`} role="alert" className="mt-1.5 text-sm font-medium text-destructive">{numberError}</p>
          )}
        </form>
      </Sheet>

      <Sheet
        open={sheet === 'name'}
        onClose={() => setSheet(null)}
        title="Caută după nume"
        footer={(
          <button type="submit" form={nameFormId} className="btn-primary w-full" disabled={searching} aria-busy={searching}>
            {searching ? 'Se caută…' : 'Caută participantul'}
          </button>
        )}
      >
        <form id={nameFormId} onSubmit={handlePersonSubmit} noValidate>
          <label htmlFor={nameFieldId} className="mb-1.5 block text-sm font-medium">Nume sau email</label>
          <input
            id={nameFieldId}
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            value={personQuery}
            onChange={(e) => { setPersonQuery(e.target.value); setPeople(null); setPersonError(null) }}
            placeholder="ex. Popescu sau ana@exemplu.ro"
            aria-describedby={`${nameFieldId}-description${personError ? ` ${nameFieldId}-error` : ''}`}
            aria-invalid={personError ? true : undefined}
            className="field"
          />
          <p id={`${nameFieldId}-description`} className="mt-1.5 text-sm text-muted-foreground">
            Pentru participanții înscriși care au doar codul QR personal.
          </p>
          {personError && (
            <p id={`${nameFieldId}-error`} role="alert" className="mt-1.5 text-sm font-medium text-destructive">{personError}</p>
          )}
        </form>

        {people && people.length === 0 && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">Niciun participant înscris nu se potrivește.</p>
        )}
        {people && people.length > 0 && (
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border" aria-label="Rezultate">
            {people.map((person) => (
              <li key={person.id}>
                <Link
                  href={attendanceHref(person.id)}
                  className="flex min-h-14 flex-col justify-center px-4 py-2.5 transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="text-base font-medium">{person.name}</span>
                  {person.email && person.email !== person.name && (
                    <span className="truncate text-sm text-muted-foreground">{person.email}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </div>
  )
}

const TONE_ICON: Record<TicketTone, typeof FaCheck> = {
  success: FaCheck,
  warning: FaExclamation,
  destructive: FaTimes,
}

interface ResultPanelProps {
  result: ScanResult
  headingId: string
  headingRef: RefObject<HTMLHeadingElement | null>
  confirming: boolean
  error: string | null
  onConfirm: (ticket: TicketLookup) => void
  onDismiss: () => void
}

function ResultPanel({ result, headingId, headingRef, confirming, error, onConfirm, onDismiss }: ResultPanelProps) {
  let tone: TicketTone | null = null
  let status = ''
  let body: ReactNode = null
  let title = ''
  let primary: ReactNode = (
    <button type="button" onClick={onDismiss} className="btn-secondary h-14 w-full">
      Scanează următorul
    </button>
  )

  if (result.kind === 'loading') {
    title = 'Se verifică codul…'
    primary = null
  } else if (result.kind === 'missing') {
    tone = 'destructive'
    status = 'Cod invalid'
    title = result.title
    body = <p className="text-sm text-muted-foreground">{result.message}</p>
  } else if (result.kind === 'person') {
    tone = 'success'
    status = 'Cod personal'
    title = result.person.name
    body = (
      <p className="text-sm text-muted-foreground">
        {result.person.email && result.person.email !== result.person.name ? `${result.person.email} · ` : ''}
        Confirmați prezența la workshopul de azi.
      </p>
    )
    primary = (
      <Link href={attendanceHref(result.person.id)} className="btn-primary h-14 w-full">
        Confirmă prezența
      </Link>
    )
  } else {
    const { ticket } = result
    const allowed = ticket.entries?.allowed ?? 1
    const remaining = ticket.status === 'cancelled' ? 0 : ticket.entries?.remaining ?? (ticket.status === 'active' ? 1 : 0)
    tone = ticketTone(ticket.status, remaining)
    status = TONE_LABEL[tone]
    title = ticket.owner.name
    const last = describeLastValidation(ticket.usedAt)
    const extra = (ticket.entries?.extraWorkshops ?? 0) > 0
    body = (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground">{ticket.ticketTitle}</span>
          {' · '}
          <span className="font-mono tabular-nums">{formatTicketNumber(ticket.ticketNumber)}</span>
        </p>
        {ticket.workshops && (
          <p className="text-sm font-medium text-foreground">
            {extra ? `Include workshop suplimentar: ${ticket.workshops}` : ticket.workshops}
          </p>
        )}
        {tone === 'warning' && (
          <p className="text-sm text-foreground">
            {allowed > 1 ? 'Toate intrările au fost folosite.' : 'Biletul a fost deja validat.'}
            {last && <> Ultima validare: <strong className="font-semibold">{last}</strong>.</>}
          </p>
        )}
        {tone === 'destructive' && (
          <p className="text-sm text-foreground">Biletul a fost anulat și nu dă acces.</p>
        )}
        {allowed > 1 && ticket.status !== 'cancelled' && <EntriesMeter remaining={remaining} allowed={allowed} />}
      </div>
    )
    if (tone === 'success') {
      primary = (
        <button
          type="button"
          onClick={() => onConfirm(ticket)}
          disabled={confirming}
          aria-busy={confirming}
          className="btn-primary h-14 w-full text-lg"
        >
          {confirming ? 'Se confirmă…' : 'Confirmă intrarea'}
        </button>
      )
    }
  }

  const Icon = tone ? TONE_ICON[tone] : null
  const toneClasses = tone ? TONE_CLASSES[tone] : null
  const ticketId = result.kind === 'ticket' ? result.ticket.ticketId : null

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={result.kind === 'loading'}
      data-tone={tone ?? 'pending'}
      onKeyDown={(e) => { if (e.key === 'Escape') onDismiss() }}
      className={`${styles.panel} absolute inset-x-0 bottom-0 z-10 max-h-[85dvh] overflow-y-auto rounded-t-2xl border border-b-0 border-border bg-card shadow-2xl`}
    >
      <div className={`h-1.5 ${toneClasses?.strip ?? 'bg-border'}`} aria-hidden="true" />
      <div className="mx-auto max-w-md space-y-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        <div className="flex items-start gap-3">
          {Icon && toneClasses ? (
            <span className={`mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${toneClasses.badge}`} aria-hidden="true">
              <Icon className="h-4 w-4" />
            </span>
          ) : (
            <span className="mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center" aria-hidden="true">
              <span className="h-6 w-6 rounded-full border-2 border-muted-foreground border-r-transparent motion-safe:animate-spin" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            {status && toneClasses && (
              <p aria-hidden="true" className={`text-sm font-semibold uppercase tracking-wide ${toneClasses.text}`}>{status}</p>
            )}
            <h2 id={headingId} ref={headingRef} tabIndex={-1} className="break-words text-xl font-semibold leading-tight outline-none">
              {status ? <><span className="sr-only">{status}:</span>{' '}</> : null}
              {title}
            </h2>
          </div>
          {result.kind !== 'loading' && (
            <button type="button" onClick={onDismiss} className="btn-icon -mr-2 -mt-1 text-muted-foreground" aria-label="Închide și scanează următorul">
              <FaTimes aria-hidden="true" />
            </button>
          )}
        </div>

        {body}

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        {primary}

        {ticketId && (
          <Link href={`/dashboard/moderator/tickets/${ticketId}`} className="btn-ghost min-h-11 w-full text-sm font-medium text-muted-foreground">
            Detalii bilet
          </Link>
        )}
      </div>
    </section>
  )
}
