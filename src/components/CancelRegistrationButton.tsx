'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { registerForWorkshop } from '@/app/congres/workshops/actions'
import { useToast } from '@/components/ui/ToastProvider'

/** Cancels a registration from the account, without the public workshop pages. */
export default function CancelRegistrationButton({ workshopId, title }: { workshopId: string; title: string }) {
  const router = useRouter()
  const { showToast } = useToast()
  const [isPending, startTransition] = useTransition()

  function cancel() {
    if (!window.confirm(`Sigur vrei să anulezi înscrierea la „${title}”? Locul tău va fi eliberat.`)) return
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
        showToast('Înscrierea a fost anulată.', 'info')
        router.refresh()
      } catch {
        showToast('A apărut o eroare. Te rugăm încearcă din nou.', 'error')
      }
    })
  }

  return (
    <button
      type="button"
      onClick={cancel}
      disabled={isPending}
      className="inline-flex min-h-11 flex-shrink-0 items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive disabled:cursor-wait disabled:opacity-60"
    >
      {isPending ? 'Se anulează…' : 'Anulează înscrierea'}
    </button>
  )
}
