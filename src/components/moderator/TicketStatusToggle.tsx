'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { FaCheck, FaUndo } from 'react-icons/fa'

interface TicketStatusToggleProps {
  ticketId: string
  initialStatus: 'active' | 'used' | 'cancelled'
  /** Entries the ticket allows and how many were confirmed; a single-use ticket allows 1. */
  allowed?: number
  initialUsed?: number
  large?: boolean
  canReactivate?: boolean
}

/** Short buzz on supported phones; feedback is optional. */
function buzz(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  } catch {
    // Vibration may be blocked; ignore.
  }
}

/**
 * Confirms entries on a ticket. A single-use ticket is marked used; a ticket
 * with several entries (one per workshop) counts down and shows what is left.
 * Admins can give the last entry back, from a separate button behind a
 * confirmation, so a repeated tap on the main button never undoes an entry.
 */
export default function TicketStatusToggle({ ticketId, initialStatus, allowed: initialAllowed = 1, initialUsed, large, canReactivate = false }: TicketStatusToggleProps) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [status, setStatus] = useState(initialStatus)
  const [allowed, setAllowed] = useState(initialAllowed)
  const [used, setUsed] = useState(initialUsed ?? (initialStatus === 'used' ? initialAllowed : 0))
  const [isPending, startTransition] = useTransition()

  const cancelled = status === 'cancelled'
  const multiple = allowed > 1
  const remaining = cancelled ? 0 : Math.max(0, allowed - used)
  const full = !cancelled && remaining === 0

  const send = (next: 'used' | 'active') => {
    startTransition(async () => {
      setError('')
      setResult(null)
      try {
        const res = await fetch('/api/admin/tickets/status', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticketId, status: next }),
        })
        const data = await res.json()
        if (!res.ok) {
          if (data?.ticket && data?.entries) {
            setStatus(data.ticket.status)
            setAllowed(data.entries.allowed)
            setUsed(data.entries.used)
            router.refresh()
          }
          throw new Error(data.error || 'Nu am putut actualiza biletul.')
        }
        setStatus(data.ticket.status)
        if (data.entries) {
          setAllowed(data.entries.allowed)
          setUsed(data.entries.used)
        }
        if (next === 'used') {
          buzz(80)
          const left = data.entries ? Math.max(0, data.entries.allowed - data.entries.used) : 0
          setResult({
            type: 'success',
            message: data.entries && data.entries.allowed > 1
              ? `Intrare confirmată. Mai rămân ${left} din ${data.entries.allowed}.`
              : 'Intrare confirmată. Biletul a fost validat.',
          })
        } else {
          setResult({ type: 'success', message: 'Validarea a fost anulată.' })
        }
        // Keeps the server-rendered status and counters around the button current.
        router.refresh()
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Nu am putut actualiza biletul.'
        if (next === 'used') {
          buzz([120, 80, 120])
          setResult({ type: 'error', message })
        } else {
          setError(message)
        }
      }
    })
  }

  const undo = () => {
    const question = multiple
      ? 'Anulați ultima intrare confirmată pe acest bilet?'
      : 'Anulați validarea? Biletul va putea fi folosit din nou la intrare.'
    if (window.confirm(question)) send('active')
  }

  const size = large ? 'w-full px-4 py-3 text-sm' : 'px-3 py-1.5 text-xs'
  const base = 'inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background'

  return (
    <div>
      {result && (
        <p
          role={result.type === 'error' ? 'alert' : 'status'}
          className={`${large ? 'mb-3 px-4 py-3 text-base' : 'mb-1.5 px-2 py-1 text-xs'} rounded-md border font-semibold ${
            result.type === 'success'
              ? 'border-accent/50 bg-accent/15 text-accent'
              : 'border-destructive/50 bg-destructive/15 text-destructive'
          }`}
        >
          {result.message}
        </p>
      )}
      {multiple && !cancelled && (
        <p className={`text-muted-foreground ${large ? 'mb-3 text-sm' : 'mb-1.5 text-xs'}`} aria-live="polite">
          Intrări rămase: <strong className={remaining > 0 ? 'text-accent' : 'text-foreground'}>{remaining}</strong> din {allowed}
        </p>
      )}
      <button
        type="button"
        onClick={() => send('used')}
        disabled={isPending || cancelled || full}
        aria-busy={isPending}
        className={`${base} ${size} ${
          full
            ? 'bg-secondary/10 text-secondary border border-secondary/30'
            : cancelled
            ? 'bg-destructive/10 text-destructive border border-destructive/30'
            : 'bg-muted text-muted-foreground border border-border hover:bg-accent/10 hover:text-accent'
        }`}
      >
        {isPending ? (
          <span className="h-3 w-3 animate-spin rounded-full border border-current border-r-transparent" aria-hidden="true" />
        ) : full ? (
          <>
            <FaCheck className="h-3 w-3" aria-hidden="true" />
            {multiple ? 'Toate intrările folosite' : 'Folosit'}
          </>
        ) : cancelled ? (
          'Anulat'
        ) : (
          <>
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            {multiple ? 'Confirmă intrarea' : 'Marchează folosit'}
          </>
        )}
      </button>
      {canReactivate && !cancelled && used > 0 && (
        <button
          type="button"
          onClick={undo}
          disabled={isPending}
          className={`${base} ${large ? 'mt-2 w-full px-4 py-2 text-xs' : 'ml-2 px-2 py-1.5 text-xs'} border border-border text-muted-foreground hover:text-foreground`}
        >
          <FaUndo className="h-2.5 w-2.5" aria-hidden="true" />
          {multiple ? 'Anulează ultima intrare' : 'Anulează validarea'}
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}
