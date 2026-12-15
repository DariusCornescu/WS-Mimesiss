'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { registerForWorkshop } from '@/app/congres/workshops/actions'
import { useToast } from '@/components/ui/ToastProvider'
import Sheet from '@/components/ui/Sheet'

/**
 * Cancels a registration from the account, without the public workshop pages.
 * The first tap opens a confirm step; the seat is released only from there.
 */
export default function CancelRegistrationButton({ workshopId, title }: { workshopId: string; title: string }) {
  const router = useRouter()
  const { showToast } = useToast()
  const [isPending, startTransition] = useTransition()
  const [confirming, setConfirming] = useState(false)

  function cancel() {
    const formData = new FormData()
    formData.set('workshopId', workshopId)
    formData.set('action', 'cancel')
    startTransition(async () => {
      try {
        const result = await registerForWorkshop(formData)
        if (!result.success) {
          showToast(result.error || 'A apărut o eroare. Te rugăm încearcă din nou.', 'error')
          return
        }
        setConfirming(false)
        showToast('Înscrierea a fost anulată.', 'info')
        router.refresh()
      } catch {
        showToast('A apărut o eroare. Te rugăm încearcă din nou.', 'error')
      }
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        disabled={isPending}
        className="btn-danger min-h-11 flex-shrink-0 px-4 text-sm"
      >
        {isPending ? 'Se anulează…' : 'Anulează înscrierea'}
      </button>
      <Sheet
        open={confirming}
        onClose={() => { if (!isPending) setConfirming(false) }}
        title="Anulezi înscrierea?"
        description={`Locul tău la „${title}” se eliberează pentru alt participant.`}
        footer={(
          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => setConfirming(false)} disabled={isPending}>
              Păstrează locul
            </button>
            <button type="button" className="btn-danger flex-1" onClick={cancel} disabled={isPending} aria-busy={isPending || undefined}>
              {isPending ? 'Se anulează…' : 'Da, anulează'}
            </button>
          </div>
        )}
      >
        <p className="text-sm leading-6 text-muted-foreground">Te poți înscrie din nou doar dacă mai sunt locuri și înscrierile sunt deschise.</p>
      </Sheet>
    </>
  )
}
