'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FaArrowLeft, FaSearch, FaTicketAlt, FaUser } from 'react-icons/fa'
import Link from 'next/link'
import { SCAN_INTERVAL_MS, UNKNOWN_CODE_PAUSE_MS, cameraErrorMessage, scanTarget, vibrate } from '@/lib/scan-target'

interface TicketLookup {
  ticketId: string
  ticketNumber: number
  ticketTitle: string
  status: 'active' | 'used' | 'cancelled'
  category: string
  owner: { name: string; email: string | null }
  /** "3 workshopuri (include 1 suplimentar)"; null for a ticket without workshop access. */
  workshops?: string | null
  entries?: { allowed: number; used: number; remaining: number; extraWorkshops: number }
}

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

interface PersonResult {
  id: string
  name: string
  email: string | null
}

export default function QRScanner() {
  const router = useRouter()
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [camera, setCamera] = useState<CameraState>('starting')
  const [cameraAttempt, setCameraAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)

  // Manual input state
  const [manualOpen, setManualOpen] = useState(false)
  const [manualMode, setManualMode] = useState<'ticket' | 'person'>('ticket')
  const [ticketNumber, setTicketNumber] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [found, setFound] = useState<TicketLookup | null>(null)
  const [personQuery, setPersonQuery] = useState('')
  const [people, setPeople] = useState<PersonResult[] | null>(null)

  useEffect(() => {
    // Set by cleanup: a getUserMedia call that resolves after the scanner
    // has gone away must stop its stream instead of keeping the camera on.
    let cancelled = false
    let stream: MediaStream | null = null
    let animationId = 0
    let busy = false
    let done = false
    let lastAttempt = 0
    let ignoreUntil = 0
    let detectErrorReported = false
    let noticeTimer: ReturnType<typeof setTimeout> | undefined

    function fail(message: string) {
      setCamera('failed')
      setError(message)
      setManualOpen(true)
    }

    function handleCode(raw: string) {
      const target = scanTarget(raw)
      if (target) {
        done = true
        vibrate(60)
        setNotice(null)
        setOpening(true)
        router.push(target)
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
        if (cancelled || done) return
        animationId = requestAnimationFrame(tick)
        const video = videoRef.current
        if (!video || busy || now < ignoreUntil || now - lastAttempt < SCAN_INTERVAL_MS) return
        if (video.readyState < video.HAVE_CURRENT_DATA || !video.videoWidth) return
        lastAttempt = now
        busy = true
        decode(video)
          .then((raw) => { if (raw && !cancelled && !done) handleCode(raw) })
          .catch((err: unknown) => {
            // Runs several times a second, so only surface the first failure.
            if (detectErrorReported || cancelled) return
            detectErrorReported = true
            console.error('QR detection error:', err)
            setError('Scanarea automată are probleme. Puteți căuta și manual mai jos.')
            setManualOpen(true)
          })
          .finally(() => { busy = false })
      }
      animationId = requestAnimationFrame(tick)
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail('Camera nu este disponibilă în acest browser. Căutați manual mai jos.')
        return
      }

      let decode: Decoder
      try {
        decode = await createDecoder(canvasRef.current ?? document.createElement('canvas'))
      } catch (err) {
        console.error('QR decoder error:', err)
        if (!cancelled) fail('Scanarea automată nu a putut porni. Căutați manual mai jos.')
        return
      }
      if (cancelled) return

      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      } catch (err) {
        console.error('Camera error:', err)
        if (!cancelled) fail(cameraErrorMessage((err as { name?: string })?.name))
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
  }, [router, cameraAttempt])

  const retryCamera = () => {
    setError(null)
    setCamera('starting')
    setCameraAttempt(n => n + 1)
  }

  const handleLookup = async () => {
    const num = ticketNumber.trim()
    if (!/^\d{1,9}$/.test(num) || Number(num) < 1) {
      setLookupError('Număr de bilet invalid')
      return
    }
    setLookupLoading(true)
    setLookupError(null)
    setFound(null)
    try {
      const res = await fetch(`/api/admin/tickets/lookup?number=${encodeURIComponent(num)}`)
      const data = await res.json()
      if (!res.ok) {
        setLookupError(data.error || 'Eroare necunoscută')
      } else {
        setFound(data)
      }
    } catch {
      setLookupError('Eroare de rețea')
    } finally {
      setLookupLoading(false)
    }
  }

  const handleConfirm = () => {
    if (found) router.push(`/dashboard/moderator/tickets/${found.ticketId}`)
  }

  const handlePersonLookup = async () => {
    const q = personQuery.trim()
    if (q.length < 3) {
      setLookupError('Introduceți cel puțin 3 caractere din nume sau email.')
      return
    }
    setLookupLoading(true)
    setLookupError(null)
    setPeople(null)
    try {
      const res = await fetch(`/api/admin/attendance/lookup?q=${encodeURIComponent(q)}`)
      const data = await res.json()
      if (!res.ok) {
        setLookupError(data.error || 'Eroare necunoscută')
      } else {
        setPeople(data.results ?? [])
      }
    } catch {
      setLookupError('Eroare de rețea')
    } finally {
      setLookupLoading(false)
    }
  }

  const switchMode = (mode: 'ticket' | 'person') => {
    setManualMode(mode)
    setLookupError(null)
  }

  const resetManual = () => {
    setManualOpen(false)
    setTicketNumber('')
    setFound(null)
    setPersonQuery('')
    setPeople(null)
    setLookupError(null)
  }

  const statusColor = (s: string) =>
    s === 'used' ? 'text-green-400' : s === 'cancelled' ? 'text-red-400' : 'text-accent'
  const statusLabel = (s: string) =>
    s === 'used' ? 'Folosit' : s === 'cancelled' ? 'Anulat' : 'Activ'

  return (
    <div className="space-y-4">
      <div className="mimesiss-card overflow-hidden">
        {camera !== 'failed' && (
          <div className="relative w-full min-h-[300px] bg-black">
            <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
            <canvas ref={canvasRef} className="hidden" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-64 h-64 border-2 border-primary rounded-lg" />
            </div>
            {(opening || camera === 'starting') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 text-foreground">
                <div className="h-8 w-8 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
                <p className="text-sm font-medium">{opening ? 'Cod citit, se deschide…' : 'Se pornește camera…'}</p>
              </div>
            )}
          </div>
        )}
        <div className="p-4 bg-muted/30 text-center space-y-3" aria-live="polite">
          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : notice ? (
            <p className="text-sm font-medium text-destructive">{notice}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {opening ? 'Cod citit, se deschide…' : 'Scanați QR-ul de pe bilet sau codul personal al participantului'}
            </p>
          )}
          {camera === 'failed' && (
            <button type="button" onClick={retryCamera} className="mimesiss-btn-secondary text-sm">
              Reîncearcă camera
            </button>
          )}
        </div>
      </div>

      {/* Manual input panel */}
      {manualOpen ? (
        <div className="mimesiss-card p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tip căutare">
            <button
              type="button"
              aria-pressed={manualMode === 'ticket'}
              onClick={() => switchMode('ticket')}
              className={`min-h-11 rounded-md border px-3 text-sm font-medium transition-colors ${manualMode === 'ticket' ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              Număr bilet
            </button>
            <button
              type="button"
              aria-pressed={manualMode === 'person'}
              onClick={() => switchMode('person')}
              className={`min-h-11 rounded-md border px-3 text-sm font-medium transition-colors ${manualMode === 'person' ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted-foreground hover:text-foreground'}`}
            >
              Nume sau email
            </button>
          </div>

          {manualMode === 'person' ? (
            <>
              <p className="text-xs text-muted-foreground">
                Pentru participanții care au doar codul QR personal (fără bilet).
              </p>
              <div className="flex gap-2">
                <input
                  type="search"
                  aria-label="Numele sau emailul participantului"
                  value={personQuery}
                  onChange={(e) => { setPersonQuery(e.target.value); setPeople(null); setLookupError(null) }}
                  onKeyDown={(e) => e.key === 'Enter' && handlePersonLookup()}
                  placeholder="ex. Popescu sau ana@exemplu.ro"
                  autoComplete="off"
                  className="flex-1 bg-input border border-border rounded-md px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  autoFocus
                />
                <button
                  type="button"
                  aria-label="Caută participantul"
                  onClick={handlePersonLookup}
                  disabled={lookupLoading || personQuery.trim().length < 3}
                  className="mimesiss-btn-primary text-sm px-4 disabled:opacity-50"
                >
                  {lookupLoading ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
                  ) : (
                    <FaSearch className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {lookupError && (
                <p className="text-sm text-destructive">{lookupError}</p>
              )}

              {people && people.length === 0 && (
                <p className="text-sm text-muted-foreground">Niciun participant înscris nu se potrivește.</p>
              )}

              {people && people.length > 0 && (
                <ul className="space-y-2">
                  {people.map((person) => (
                    <li key={person.id}>
                      <button
                        type="button"
                        onClick={() => router.push(`/dashboard/moderator/attendance/${encodeURIComponent(person.id)}`)}
                        className="flex w-full min-h-12 items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:border-accent/50 hover:bg-accent/10"
                      >
                        <FaUser className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-foreground">{person.name}</span>
                          {person.email && person.email !== person.name && (
                            <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
          <>
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              aria-label="Numărul biletului"
              value={ticketNumber}
              onChange={(e) => { setTicketNumber(e.target.value); setFound(null); setLookupError(null) }}
              onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
              placeholder="ex. 42"
              className="flex-1 bg-input border border-border rounded-md px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              autoFocus
            />
            <button
              type="button"
              aria-label="Caută biletul"
              onClick={handleLookup}
              disabled={lookupLoading || !ticketNumber.trim()}
              className="mimesiss-btn-primary text-sm px-4 disabled:opacity-50"
            >
              {lookupLoading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
              ) : (
                <FaSearch className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {lookupError && (
            <p className="text-sm text-destructive">{lookupError}</p>
          )}

          {found && (
            <div className="border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FaTicketAlt className="h-4 w-4 text-accent" />
                  <span className="font-mono text-accent font-semibold">
                    #{String(found.ticketNumber).padStart(4, '0')}
                  </span>
                </div>
                <span className={`text-xs font-medium ${statusColor(found.status)}`}>
                  {statusLabel(found.status)}
                </span>
              </div>
              <p className="text-sm font-medium text-foreground">{found.ticketTitle}</p>
              {found.workshops && (
                <p className={`text-sm font-semibold ${(found.entries?.extraWorkshops ?? 0) > 0 ? 'text-accent' : 'text-foreground'}`}>
                  {(found.entries?.extraWorkshops ?? 0) > 0 ? `Include workshop suplimentar: ${found.workshops}` : found.workshops}
                </p>
              )}
              {found.entries && found.entries.allowed > 1 && found.status !== 'cancelled' && (
                <p className="text-sm text-muted-foreground">
                  Intrări rămase: <strong className="text-foreground">{found.entries.remaining}</strong> din {found.entries.allowed}
                </p>
              )}
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <FaUser className="h-3.5 w-3.5 shrink-0" />
                <span>{found.owner.name}</span>
                {found.owner.email && found.owner.email !== found.owner.name && (
                  <span className="text-xs">({found.owner.email})</span>
                )}
              </div>
              <button onClick={handleConfirm} className="w-full mimesiss-btn-primary text-sm">
                Deschide bilet
              </button>
            </div>
          )}
          </>
          )}

          <button onClick={resetManual} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors">
            Anulează
          </button>
        </div>
      ) : (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="flex-1 mimesiss-btn-secondary text-sm"
          >
            Introdu manual
          </button>
          <Link href="/dashboard/moderator" className="mimesiss-btn-secondary text-sm flex items-center gap-2">
            <FaArrowLeft className="h-3 w-3" />
            Înapoi
          </Link>
        </div>
      )}
    </div>
  )
}
