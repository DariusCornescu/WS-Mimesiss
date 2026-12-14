import Link from 'next/link'
import { withReturnTo } from '@/lib/return-to'

/**
 * Tells a participant which profile details are still missing before they can
 * buy a ticket. Shown on the payment page and in the account while sales are
 * open; the purchase itself is checked again on the server.
 */
export default function ProfilePurchaseReminder({ missing, returnTo }: { missing: string[]; returnTo?: string }) {
  if (missing.length === 0) return null
  const items = missing.length > 1
    ? `${missing.slice(0, -1).join(', ')} și ${missing[missing.length - 1]}`
    : missing[0]

  return (
    <div role="status" className="rounded-xl border border-warning/40 bg-card p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-warning">
        Profil incomplet
      </p>
      <h2 className="mt-2 text-lg font-semibold leading-snug text-foreground">Completează-ți profilul ca să poți cumpăra bilet</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        Pentru cumpărare mai avem nevoie de {items}. Durează un minut.
      </p>
      <Link href={withReturnTo('/dashboard/profile', returnTo)} className="btn-primary mt-4 w-full sm:w-auto">
        Completează profilul
      </Link>
    </div>
  )
}
