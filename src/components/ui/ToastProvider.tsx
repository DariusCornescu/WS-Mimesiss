'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Toast, type ToastType } from './Toast'

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void
}

const ToastContext = createContext<ToastContextType | undefined>(undefined)

interface ToastMessage {
  id: number
  message: string
  type: ToastType
}

/** Visible at once; older ones stay mounted, hidden and inert until space frees up. */
const LIMIT = 3

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(false)
  const nextId = useRef(0)
  const viewport = useRef<HTMLElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++nextId.current
    setToasts(prev => [...prev, { id, message, type }])
  }, [])

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(toast => toast.id !== id))
  }, [])

  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === 'hidden')
    // F6 moves focus into the notification region and back, as in Base UI.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F6' || !viewport.current || !viewport.current.querySelector('button')) return
      event.preventDefault()
      if (viewport.current.contains(document.activeElement)) {
        returnFocus.current?.focus()
      } else {
        returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        viewport.current.querySelector<HTMLElement>('[data-type]:not([data-limited]) button')?.focus()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const value = useMemo(() => ({ showToast }), [showToast])
  const paused = hovered || focused || hidden

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Bottom of the screen on phones (above the tab bar, near the thumb),
          top-right from `sm` up. Newest toast is closest to the edge. */}
      <section
        ref={viewport}
        aria-label="Notificări (F6)"
        tabIndex={-1}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false) }}
        className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--tabbar-h)+0.75rem)] z-[60] flex flex-col-reverse gap-2 outline-none sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-4 sm:flex-col"
      >
        {toasts.map((toast, index) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            paused={paused}
            limited={index < toasts.length - LIMIT}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </section>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}
