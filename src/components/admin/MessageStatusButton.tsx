'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Toggles a join-form message between new and handled. */
export default function MessageStatusButton({ id, status }: { id: string; status: 'new' | 'handled' }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const next = status === 'new' ? 'handled' : 'new'

  async function toggle() {
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/admin/messages', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: next }) })
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { error?: string }
        throw new Error(data.error || 'Mesajul nu a putut fi actualizat.')
      }
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Mesajul nu a putut fi actualizat.')
    } finally {
      setPending(false)
    }
  }

  return <div className="flex flex-col items-start gap-1">
    <button type="button" onClick={toggle} disabled={pending} className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold text-foreground transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
      {pending ? 'Se salvează…' : status === 'new' ? 'Marchează rezolvat' : 'Redeschide'}
    </button>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>
}
