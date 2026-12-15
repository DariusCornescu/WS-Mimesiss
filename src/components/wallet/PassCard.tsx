import { FaBan, FaCheckCircle, FaHistory } from 'react-icons/fa'
import TicketQRPopover from '@/components/TicketQRPopover'
import type { PassStatus, WalletPass } from '@/lib/wallet'

const STATUS: Record<PassStatus, { label: string; className: string; Icon: typeof FaCheckCircle }> = {
  valid: { label: 'Valabil', className: 'border-success/40 bg-success/15 text-success', Icon: FaCheckCircle },
  used: { label: 'Folosit', className: 'border-border bg-muted text-muted-foreground', Icon: FaHistory },
  cancelled: { label: 'Anulat', className: 'border-destructive/40 bg-destructive/15 text-destructive', Icon: FaBan },
}

export function PassStatusChip({ status }: { status: PassStatus }) {
  const { label, className, Icon } = STATUS[status]
  return (
    <span className={`status-chip border ${className}`} data-status={status}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  )
}

/**
 * One pass in the wallet: event strip, title, holder, ticket number and the
 * single action that opens the entry view. A cancelled pass never shows a QR.
 */
export default function PassCard({ pass }: { pass: WalletPass }) {
  const label = pass.number ? `${pass.title} #${pass.number}` : pass.title
  return (
    <article
      aria-label={label}
      data-status={pass.status}
      className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex min-h-11 items-center justify-between gap-3 bg-[hsl(var(--brand-header))] px-4 py-2.5">
        <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-[0.16em] text-primary-foreground">{pass.eventLabel}</p>
        <span className="rounded-full bg-card">
          <PassStatusChip status={pass.status} />
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <h3 className="text-lg font-semibold leading-snug tracking-tight text-foreground">{pass.title}</h3>

        <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-3">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Titular</dt>
            <dd className="mt-0.5 truncate text-base font-medium text-foreground">{pass.holder}</dd>
          </div>
          {pass.number && (
            <div className="text-right">
              <dt className="text-xs font-medium text-muted-foreground">Nr. bilet</dt>
              <dd className="mt-0.5 font-mono text-2xl font-semibold tracking-[0.08em] text-foreground">#{pass.number}</dd>
            </div>
          )}
        </dl>

        {pass.detail && <p className="text-sm leading-6 text-muted-foreground">{pass.detail}</p>}

        <div className="mt-auto border-t border-dashed border-border pt-4">
          {pass.status === 'cancelled' ? (
            <p className="text-sm leading-6 text-destructive">Biletul a fost anulat sau rambursat și nu mai este valabil la intrare.</p>
          ) : (
            <TicketQRPopover
              qrPath={pass.qrPath}
              ticketLabel={label}
              eventLabel={pass.eventLabel}
              title={pass.title}
              number={pass.number}
              holder={pass.holder}
              detail={pass.detail}
              actionLabel={pass.status === 'used' ? 'Arată codul' : pass.actionLabel}
              variant={pass.status === 'used' ? 'secondary' : 'primary'}
            />
          )}
        </div>
      </div>
    </article>
  )
}
