'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FaHistory } from 'react-icons/fa'
import { backfillRegistrationLogAction } from '@/app/admin/workshops/actions'

/** Copies registrations missing from the history into it. */
export default function BackfillRegistrationLogButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleBackfill = async () => {
    setLoading(true)
    setMessage(null)
    try {
      const result = await backfillRegistrationLogAction()
      if (result.success) {
        setMessage({ type: 'success', text: 'message' in result && result.message ? result.message : 'Jurnal actualizat.' })
        router.refresh()
      } else {
        setMessage({ type: 'error', text: result.error ?? 'Nu am putut actualiza jurnalul.' })
      }
    } catch {
      setMessage({ type: 'error', text: 'Nu am putut actualiza jurnalul.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleBackfill}
        disabled={loading}
        aria-busy={loading}
        className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        <FaHistory aria-hidden="true" className="mr-2 h-4 w-4" />
        {loading ? 'Se copiază…' : 'Copiază înscrierile în jurnal'}
      </button>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`rounded-md border px-3 py-2 text-sm ${message.type === 'success' ? 'border-accent/40 bg-accent/10 text-foreground' : 'border-destructive/40 bg-destructive/10 text-destructive'}`}
        >
          {message.text}
        </div>
      )}
    </div>
  )
}
