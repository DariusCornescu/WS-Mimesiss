'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { FaTimes } from 'react-icons/fa'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  /** Sticky action area pinned above the safe area, e.g. the primary button. */
  footer?: ReactNode
}

const EXIT_FALLBACK_MS = 300

/**
 * Bottom sheet on phones, centred dialog from `sm` up. Built on a modal
 * <dialog>: focus moves in and is trapped, Escape closes it and the page
 * behind is inert. State is exposed as data attributes (data-open,
 * data-starting-style, data-ending-style) so CSS transitions can run both
 * ways, and the dialog stays mounted until its exit transition finishes.
 */
export default function Sheet({ open, onClose, title, description, children, footer }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const returnFocusTo = useRef<HTMLElement | null>(null)
  const [phase, setPhase] = useState<'closed' | 'starting' | 'open' | 'ending'>('closed')
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return

    if (open && !dialog.open) {
      returnFocusTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      dialog.showModal()
      // On touch screens, focus the sheet itself so the keyboard does not pop
      // up over the content; keyboards still land on the first control.
      if (window.matchMedia('(pointer: coarse)').matches) dialog.focus()
      setPhase('starting')
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setPhase('open')))
      return () => {
        cancelAnimationFrame(frame)
        document.body.style.overflow = previousOverflow
      }
    }

    if (!open && dialog.open) {
      setPhase('ending')
      const finish = () => {
        dialog.removeEventListener('transitionend', onEnd)
        clearTimeout(fallback)
        if (dialog.open) dialog.close()
        setPhase('closed')
        returnFocusTo.current?.focus({ preventScroll: true })
      }
      const onEnd = (event: TransitionEvent) => { if (event.target === dialog) finish() }
      dialog.addEventListener('transitionend', onEnd)
      const fallback = setTimeout(finish, EXIT_FALLBACK_MS)
      return () => { dialog.removeEventListener('transitionend', onEnd); clearTimeout(fallback) }
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      data-open={phase === 'starting' || phase === 'open' ? '' : undefined}
      data-starting-style={phase === 'starting' ? '' : undefined}
      data-ending-style={phase === 'ending' ? '' : undefined}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      className="sheet m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-2xl border border-b-0 border-border bg-card p-0 text-card-foreground shadow-2xl outline-none backdrop:bg-background/75 sm:m-auto sm:max-h-[85dvh] sm:max-w-lg sm:rounded-2xl sm:border-b"
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="mx-auto mt-2.5 h-1 w-9 flex-shrink-0 rounded-full bg-border sm:hidden" aria-hidden="true" />
        <header className="flex flex-shrink-0 items-start gap-3 px-5 pb-3 pt-3 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold leading-snug tracking-tight">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn-icon -mr-2 -mt-1 text-muted-foreground" aria-label="Închide">
            <FaTimes aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && (
          <footer className="flex-shrink-0 border-t border-border bg-card px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  )
}
