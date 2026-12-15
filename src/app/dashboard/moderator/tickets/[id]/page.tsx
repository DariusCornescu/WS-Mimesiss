import { notFound } from 'next/navigation'
import { requireRoleOrRedirect } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, User } from '@/models'
import type { IUser } from '@/models'
import { FaArrowLeft, FaCheck, FaExclamation, FaTimes } from 'react-icons/fa'
import Link from 'next/link'
import mongoose from 'mongoose'
import TicketStatusToggle from '@/components/moderator/TicketStatusToggle'
import { entriesForTickets } from '@/lib/ticket-entitlements'
import { ticketEntries, workshopsLabel } from '@/lib/ticket-entries'
import {
  TONE_CLASSES,
  TONE_LABEL,
  describeLastValidation,
  formatTicketNumber,
  ticketTone,
  type TicketStatus,
} from '@/components/moderator/ticket-state'

export const dynamic = 'force-dynamic'

const TONE_ICON = { success: FaCheck, warning: FaExclamation, destructive: FaTimes }

export default async function ModeratorTicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const staff = await requireRoleOrRedirect('admin', 'moderator')

  if (!mongoose.isValidObjectId(id)) notFound()

  await connectDB()

  const ticket = await IssuedTicket.findById(id).lean()
  if (!ticket) notFound()

  const owner = await User.findOne({ clerkId: ticket.clerkId }).lean() as IUser | null
  const displayName = owner
    ? owner.firstName && owner.lastName
      ? `${owner.firstName} ${owner.lastName}`
      : owner.email
    : ticket.clerkId

  const entries = (await entriesForTickets([ticket])).get(String(ticket._id)) ?? ticketEntries(ticket, null)
  const workshops = workshopsLabel(entries)
  const status = ticket.status as TicketStatus
  const remaining = status === 'cancelled' ? 0 : entries.remaining
  const tone = ticketTone(status, remaining)
  const toneClasses = TONE_CLASSES[tone]
  const ToneIcon = TONE_ICON[tone]
  const lastValidation = describeLastValidation(ticket.usedAt)
  const number = formatTicketNumber(ticket.ticketNumber)

  const guidance = tone === 'destructive'
    ? 'Biletul a fost anulat și nu dă acces. Trimiteți participantul la un organizator.'
    : tone === 'warning'
    ? entries.allowed > 1
      ? 'Toate intrările acestui bilet au fost folosite. Un administrator poate anula ultima intrare dacă a fost o greșeală.'
      : staff.role === 'admin'
      ? 'Biletul a fost deja validat. Puteți anula validarea dacă a fost o greșeală.'
      : 'Biletul a fost deja validat. Un administrator poate reactiva biletul dacă a fost o greșeală.'
    : entries.allowed > 1
    ? 'Confirmați câte o intrare la fiecare workshop. Biletul nu mai poate fi folosit după ultima intrare.'
    : 'Verificați numele, apoi confirmați intrarea.'

  return (
    <div className="mx-auto max-w-md space-y-4 pb-4">
      <div className="flex items-center gap-1">
        <Link href="/dashboard/moderator/scan" aria-label="Înapoi la scanare" className="btn-icon -ml-2 text-muted-foreground">
          <FaArrowLeft aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            Bilet <span className="font-mono tabular-nums">{number}</span>
          </h1>
          <p className="text-sm text-muted-foreground">Validare la intrare</p>
        </div>
      </div>

      {/* Status first: the door decides from this block alone. */}
      <section
        aria-label={`Stare: ${TONE_LABEL[tone]}`}
        data-tone={tone}
        className={`overflow-hidden rounded-xl border ${toneClasses.panel}`}
      >
        <div className="flex items-start gap-4 p-5">
          <span className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full ${toneClasses.badge}`} aria-hidden="true">
            <ToneIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className={`text-2xl font-bold leading-tight ${toneClasses.text}`}>{TONE_LABEL[tone]}</p>
            <p className="mt-1 break-words text-lg font-semibold text-foreground">{displayName}</p>
            {lastValidation && tone !== 'success' && (
              <p className="mt-1 text-sm text-foreground">Ultima validare: <strong className="font-semibold">{lastValidation}</strong></p>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="ticket-details" className="rounded-xl border border-border bg-card">
        <h2 id="ticket-details" className="sr-only">Detalii bilet</h2>
        <dl className="divide-y divide-border text-sm">
          <div className="grid grid-cols-[7rem_1fr] gap-3 px-4 py-3">
            <dt className="text-muted-foreground">Bilet</dt>
            <dd className="min-w-0">
              <span className="font-medium text-foreground">{ticket.ticketTitle}</span>
              <span className="block capitalize text-muted-foreground">{ticket.category}</span>
            </dd>
          </div>
          {workshops && (
            <div className="grid grid-cols-[7rem_1fr] gap-3 px-4 py-3">
              <dt className="text-muted-foreground">Workshopuri</dt>
              <dd className="font-medium text-foreground">
                {entries.extraWorkshops > 0 ? `Include workshop suplimentar: ${workshops}` : workshops}
              </dd>
            </div>
          )}
          {owner?.email && owner.email !== displayName && (
            <div className="grid grid-cols-[7rem_1fr] gap-3 px-4 py-3">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="min-w-0 break-words text-foreground">{owner.email}</dd>
            </div>
          )}
          <div className="grid grid-cols-[7rem_1fr] gap-3 px-4 py-3">
            <dt className="text-muted-foreground">Emis la</dt>
            <dd className="text-foreground">
              {new Date(ticket.createdAt).toLocaleDateString('ro-RO', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                timeZone: 'Europe/Bucharest',
              })}
            </dd>
          </div>
        </dl>
      </section>

      <p className="text-sm text-muted-foreground">{guidance}</p>

      {/* One primary action, kept within thumb reach above the tab bar. */}
      <div className="sticky bottom-[calc(var(--tabbar-h)+0.75rem)] z-10 space-y-2 rounded-xl border border-border bg-card p-3 shadow-lg lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        {status !== 'cancelled' && (
          <TicketStatusToggle canReactivate={staff.role === 'admin'}
            ticketId={(ticket._id as { toString(): string }).toString()}
            initialStatus={status}
            allowed={entries.allowed}
            initialUsed={entries.used}
            large
          />
        )}
        <Link
          href="/dashboard/moderator/scan"
          className={tone === 'success' ? 'btn-ghost min-h-11 w-full text-sm' : 'btn-primary h-14 w-full'}
        >
          Scanează următorul
        </Link>
      </div>
    </div>
  )
}
