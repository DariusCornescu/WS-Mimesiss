'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { FaCheckCircle, FaExclamationCircle, FaInfoCircle, FaTimes } from 'react-icons/fa'

export type ToastType = 'success' | 'error' | 'info'

interface ToastProps {
  message: string
  type?: ToastType
  /** Milliseconds before auto-dismiss; errors default to longer. */
  duration?: number
  /** Timers stop while the viewport is hovered/focused or the tab is hidden. */
  paused: boolean
  /** Older toasts beyond the visible limit stay mounted but hidden and inert. */
  limited: boolean
  onClose: () => void
}

const EXIT_MS = 200
const SWIPE_DISMISS_PX = 56
const DEFAULT_DURATION: Record<ToastType, number> = { success: 5000, info: 5000, error: 8000 }

const TONES = {
  success: { border: 'border-success/45', icon: 'text-success', Icon: FaCheckCircle },
  error: { border: 'border-destructive/55', icon: 'text-destructive', Icon: FaExclamationCircle },
  info: { border: 'border-border', icon: 'text-accent', Icon: FaInfoCircle },
} as const

export function Toast({ message, type = 'info', duration, paused, limited, onClose }: ToastProps) {
  const [phase, setPhase] = useState<'starting' | 'open' | 'ending'>('starting')
  const [swipe, setSwipe] = useState<{ x: number; y: number } | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const remaining = useRef(duration ?? DEFAULT_DURATION[type])
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setPhase('open')))
    return () => cancelAnimationFrame(frame)
  }, [])

  // Count down only while the toast can actually be read.
  useEffect(() => {
    if (paused || phase === 'ending') return
    const startedAt = Date.now()
    const timer = setTimeout(() => setPhase('ending'), remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt))
    }
  }, [paused, phase])

  useEffect(() => {
    if (phase !== 'ending') return
    const timer = setTimeout(() => closeRef.current(), EXIT_MS)
    return () => clearTimeout(timer)
  }, [phase])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return
    start.current = { x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current) return
    // Swipe down or right only, matching where the stack sits.
    setSwipe({ x: Math.max(0, event.clientX - start.current.x), y: Math.max(0, event.clientY - start.current.y) })
  }
  const onPointerUp = () => {
    if (swipe && (swipe.x > SWIPE_DISMISS_PX || swipe.y > SWIPE_DISMISS_PX)) setPhase('ending')
    start.current = null
    setSwipe(null)
  }

  const tone = TONES[type]

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      aria-atomic="true"
      inert={limited}
      data-type={type}
      data-limited={limited ? '' : undefined}
      data-swiping={swipe ? '' : undefined}
      data-starting-style={phase === 'starting' ? '' : undefined}
      data-ending-style={phase === 'ending' ? '' : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={swipe ? { transform: `translate(${swipe.x}px, ${swipe.y}px)` } : undefined}
      className={`toast pointer-events-auto flex w-full touch-pan-x items-start gap-3 rounded-xl border bg-card px-4 py-3 text-card-foreground shadow-lg shadow-background/40 sm:w-[22rem] ${tone.border}`}
    >
      <tone.Icon aria-hidden="true" className={`mt-1 h-4 w-4 flex-shrink-0 ${tone.icon}`} />
      <p className="flex-1 text-sm font-medium leading-6">{message}</p>
      <button
        type="button"
        onClick={() => setPhase('ending')}
        className="btn-icon -my-1.5 -mr-2 h-9 w-9 text-muted-foreground"
        aria-label="Închide notificarea"
      >
        <FaTimes aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
