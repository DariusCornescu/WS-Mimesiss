'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { FaCheck, FaUndo } from 'react-icons/fa'
import EntriesMeter from './EntriesMeter'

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

  const label = full ? (multiple ? 'Toate intrările folosite' : 'Folosit') : cancelled ? 'Anulat' : 'Confirmă intrarea'
  // Used and cancelled are states, not actions: the disabled button keeps
  // its colour so it reads as a status rather than a greyed-out control.
  const tone = full
    ? 'border border-warning/40 bg-warning/10 text-warning disabled:opacity-100'
    : cancelled
    ? 'border border-destructive/40 bg-destructive/10 text-destructive disabled:opacity-100'
    : null
  const mainClass = large
    ? `${tone ? `btn ${tone}` : 'btn-primary text-lg'} h-14 w-full`
    : `btn min-h-11 px-3 text-sm ${tone ?? 'border border-border bg-muted text-foreground hover:border-success/60 hover:text-success'}`

  return (
    <div className={large ? 'space-y-3' : 'flex flex-wrap items-center gap-2'}>
      {result && (
        <p
          role={result.type === 'error' ? 'alert' : 'status'}
          className={`${large ? 'px-4 py-3 text-base' : 'w-full px-2 py-1 text-xs'} rounded-lg border font-semibold ${
            result.type === 'success'
              ? 'border-success/40 bg-success/10 text-success'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          }`}
        >
          {result.message}
        </p>
      )}
      {multiple && !cancelled && (large
        ? <EntriesMeter remaining={remaining} allowed={allowed} />
        : (
          <p className="w-full text-xs text-muted-foreground" aria-live="polite">
            Intrări rămase: <strong className={remaining > 0 ? 'text-success' : 'text-warning'}>{remaining}</strong> din {allowed}
          </p>
        ))}
      <button
        type="button"
        onClick={() => send('used')}
        disabled={isPending || cancelled || full}
        aria-busy={isPending}
        className={mainClass}
      >
        {isPending ? (
          <span className="h-4 w-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <>
            {full && <FaCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            {label}
          </>
        )}
      </button>
      {canReactivate && !cancelled && used > 0 && (
        <button
          type="button"
          onClick={undo}
          disabled={isPending}
          className={`btn-ghost min-h-11 text-sm font-medium text-muted-foreground ${large ? 'w-full' : 'px-3'}`}
        >
          <FaUndo className="h-3 w-3" aria-hidden="true" />
          {multiple ? 'Anulează ultima intrare' : 'Anulează validarea'}
        </button>
      )}
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </div>
  )
}
