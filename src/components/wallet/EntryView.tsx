'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { FaTimes } from 'react-icons/fa'

interface EntryViewProps {
  open: boolean
  onClose: () => void
  /** PNG data URL of the QR, already rendered. */
  qrDataUrl: string
  eventLabel: string
  title: string
  number?: string | null
  holder?: string | null
  detail?: string | null
  downloadName: string
}

/**
 * Full-screen entry view: the QR on pure white, as large as the phone allows,
 * with the ticket number underneath for manual lookup. A modal <dialog> keeps
 * focus inside and makes the page behind inert; focus returns to the trigger
 * on close. While open it asks the browser to keep the screen on (Screen Wake
 * Lock API, feature-detected) and releases the lock when it closes.
 */
export default function EntryView({ open, onClose, qrDataUrl, eventLabel, title, number, holder, detail, downloadName }: EntryViewProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const returnFocusTo = useRef<HTMLElement | null>(null)
  const [screenKeptOn, setScreenKeptOn] = useState(false)
  const titleId = useId()
  const hintId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      returnFocusTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      dialog.showModal()
      closeRef.current?.focus()
      return () => {
        document.body.style.overflow = previousOverflow
      }
    }
    if (!open && dialog.open) {
      dialog.close()
      returnFocusTo.current?.focus({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const wakeLockApi = typeof navigator !== 'undefined' && 'wakeLock' in navigator ? navigator.wakeLock : null
    if (!wakeLockApi) return
    let sentinel: WakeLockSentinel | null = null
    let disposed = false

    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const lock = await wakeLockApi.request('screen')
        if (disposed) {
          await lock.release()
          return
        }
        sentinel = lock
        setScreenKeptOn(true)
        lock.addEventListener?.('release', () => { if (!disposed) setScreenKeptOn(false) })
      } catch {
        // Denied by the browser (battery saver, no user gesture): the
        // brightness hint still applies.
      }
    }
    // The browser drops the lock when the tab is hidden; take it back.
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void request()
    }

    void request()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => {})
      sentinel = null
      setScreenKeptOn(false)
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={hintId}
      data-open={open ? '' : undefined}
      onCancel={event => { event.preventDefault(); onClose() }}
      className="entry-view m-0 h-[100dvh] max-h-none w-full max-w-none bg-white p-0 text-[hsl(var(--brand-deep))] backdrop:bg-white"
    >
      <div className="flex min-h-full flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1 pt-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(var(--primary))]">{eventLabel}</p>
            <h2 id={titleId} className="mt-1 text-lg font-semibold leading-snug tracking-tight">{title}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Închide codul"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[hsl(var(--brand-deep))] transition-colors hover:bg-[hsl(var(--brand-deep)/0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--brand-deep))] motion-reduce:transition-none"
          >
            <FaTimes className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL rendered client-side */}
          <img
            src={qrDataUrl}
            alt={number ? `Cod QR pentru biletul #${number}` : `Cod QR: ${title}`}
            width={340}
            height={340}
            className="aspect-square h-auto w-[min(84vw,340px)] [image-rendering:pixelated]"
          />
          {number && (
            <p className="font-mono text-3xl font-semibold tracking-[0.12em]" aria-label={`Bilet numărul ${number}`}>
              #{number}
            </p>
          )}
          {holder && <p className="text-base font-medium">{holder}</p>}
          {detail && <p className="max-w-xs text-sm leading-6 text-[hsl(var(--brand-deep)/0.75)]">{detail}</p>}
        </div>

        <div className="mx-auto w-full max-w-sm space-y-3 text-center">
          <p id={hintId} className="text-sm leading-6 text-[hsl(var(--brand-deep)/0.8)]">
            Mărește luminozitatea ecranului pentru o scanare rapidă.
            {screenKeptOn && ' Ecranul rămâne aprins cât timp codul e deschis.'}
          </p>
          <a
            href={qrDataUrl}
            download={downloadName}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-[hsl(var(--brand-deep)/0.25)] px-5 text-base font-semibold transition-colors hover:bg-[hsl(var(--brand-deep)/0.06)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--brand-deep))] motion-reduce:transition-none"
          >
            Salvează imaginea
          </a>
        </div>
      </div>
    </dialog>
  )
}
