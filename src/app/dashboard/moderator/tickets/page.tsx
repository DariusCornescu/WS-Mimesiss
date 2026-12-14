import Link from 'next/link'
import { requireRoleOrRedirect } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, User } from '@/models'
import { FaTicketAlt } from 'react-icons/fa'
import TicketStatusToggle from '@/components/moderator/TicketStatusToggle'
import { entriesForTickets } from '@/lib/ticket-entitlements'
import { workshopsLabel } from '@/lib/ticket-entries'
import { pageTickets } from '@/components/moderator/ticket-list'
import { TONE_CLASSES, formatTicketNumber, ticketTone, type TicketStatus } from '@/components/moderator/ticket-state'

export const dynamic = 'force-dynamic'

const SHORT_STATUS = { success: 'Activ', warning: 'Folosit', destructive: 'Anulat' } as const

function pageHref(query: string, page: number) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (page > 1) params.set('page', String(page))
  const search = params.toString()
  return search ? `/dashboard/moderator/tickets?${search}` : '/dashboard/moderator/tickets'
}

export default async function ModeratorTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>
}) {
  const staff = await requireRoleOrRedirect('admin', 'moderator')
  const params = await searchParams
  const query = (typeof params.q === 'string' ? params.q : '').trim().slice(0, 100)
  const requestedPage = Number(typeof params.page === 'string' ? params.page : 1)

  await connectDB()

  // Fetch all issued tickets sorted by ticket number
  const tickets = await IssuedTicket.find({}).sort({ ticketNumber: 1 }).lean()

  // Fetch all users referenced by these tickets in one query
  const clerkIds = [...new Set(tickets.map((t) => t.clerkId))]
  const users = await User.find({ clerkId: { $in: clerkIds } }).lean()
  const userMap = new Map(users.map((u) => [u.clerkId, u]))

  const entriesByTicket = await entriesForTickets(tickets)
  const entriesOf = (ticket: (typeof tickets)[number]) => entriesByTicket.get(String(ticket._id))

  const total = tickets.length
  const used = tickets.filter((t) => t.status !== 'cancelled' && entriesOf(t)?.remaining === 0).length
  const active = tickets.filter((t) => (entriesOf(t)?.remaining ?? 0) > 0).length
  const withAddOn = tickets.filter((t) => t.status !== 'cancelled' && (entriesOf(t)?.extraWorkshops ?? 0) > 0).length

  const rows = tickets.map((ticket) => {
    const owner = userMap.get(ticket.clerkId)
    const ownerName = owner
      ? (owner.firstName && owner.lastName ? `${owner.firstName} ${owner.lastName}` : owner.email)
      : ticket.clerkId
    const entries = entriesOf(ticket)
    const status = ticket.status as TicketStatus
    return {
      id: (ticket._id as { toString(): string }).toString(),
      ticketNumber: ticket.ticketNumber,
      ticketTitle: ticket.ticketTitle,
      category: ticket.category,
      ownerName,
      ownerEmail: owner && owner.email !== ownerName ? owner.email : null,
      createdAt: ticket.createdAt,
      status,
      entries,
      workshops: entries ? workshopsLabel(entries) : null,
      tone: ticketTone(status, status === 'cancelled' ? 0 : entries?.remaining ?? (status === 'active' ? 1 : 0)),
    }
  })

  const { items, page, pages, matched } = pageTickets(rows, query, requestedPage)
  const issuedOn = (date: Date) => new Date(date).toLocaleDateString('ro-RO', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Bucharest',
  })
  const workshopText = (row: (typeof rows)[number]) =>
    row.workshops && ((row.entries?.extraWorkshops ?? 0) > 0 ? `+${row.entries?.extraWorkshops} workshop · ${row.workshops}` : row.workshops)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Bilete emise</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Căutați un bilet și confirmați intrarea
        </p>
      </div>

      {/* Stats */}
      <dl className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="rounded-xl border border-border bg-card p-3 text-center sm:p-4">
          <dt className="text-xs text-muted-foreground">Total</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums text-foreground">{total}</dd>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 text-center sm:p-4">
          <dt className="text-xs text-muted-foreground">Folosite</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums text-warning">{used}</dd>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 text-center sm:p-4">
          <dt className="text-xs text-muted-foreground">Active</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums text-success">{active}</dd>
        </div>
      </dl>

      {withAddOn > 0 && (
        <p className="text-sm text-muted-foreground">
          Bilete cu workshop suplimentar: <strong className="text-accent">{withAddOn}</strong>
        </p>
      )}

      {tickets.length === 0 ? (
        <div className="text-center py-16 mimesiss-section-card">
          <FaTicketAlt className="mx-auto h-12 w-12 text-muted-foreground mb-3" aria-hidden="true" />
          <h2 className="text-lg font-medium text-foreground">Nu există bilete emise</h2>
          <p className="text-muted-foreground text-sm mt-1">
            Biletele vor apărea aici după ce utilizatorii le achiziționează.
          </p>
        </div>
      ) : (
        <>
          <form role="search" method="get" action="/dashboard/moderator/tickets" className="space-y-2">
            <label htmlFor="ticket-search" className="block text-sm font-medium text-foreground">Caută bilet</label>
            <div className="flex gap-2">
              <input
                id="ticket-search"
                name="q"
                type="search"
                defaultValue={query}
                autoComplete="off"
                enterKeyHint="search"
                placeholder="Nume, email sau număr"
                aria-describedby="ticket-search-result"
                className="field min-w-0 flex-1"
              />
              <button type="submit" className="btn-secondary flex-shrink-0">Caută</button>
            </div>
            <p id="ticket-search-result" className="text-sm text-muted-foreground">
              {query
                ? <>{matched === 1 ? '1 bilet găsit' : `${matched} bilete găsite`} pentru „{query}”. <Link href={pageHref('', 1)} className="font-medium text-accent underline-offset-4 hover:underline">Arată toate</Link></>
                : `${total === 1 ? '1 bilet' : `${total} bilete`}, ordonate după număr.`}
            </p>
          </form>

          {items.length === 0 ? (
            <p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              Niciun bilet nu se potrivește căutării.
            </p>
          ) : (
            <>
              {/* Phones: one card per ticket. */}
              <ul className="space-y-3 md:hidden" aria-label="Bilete">
                {items.map((row) => (
                  <li key={row.id} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <Link
                        href={`/dashboard/moderator/tickets/${row.id}`}
                        className="-m-2 inline-flex min-h-11 items-center rounded-lg p-2 font-mono text-base font-semibold tabular-nums text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        aria-label={`Bilet ${formatTicketNumber(row.ticketNumber)}, detalii`}
                      >
                        {formatTicketNumber(row.ticketNumber)}
                      </Link>
                      <span className={`status-chip ${TONE_CLASSES[row.tone].badge}`}>{SHORT_STATUS[row.tone]}</span>
                    </div>
                    <p className="mt-1 break-words text-base font-semibold text-foreground">{row.ownerName}</p>
                    {row.ownerEmail && <p className="break-words text-sm text-muted-foreground">{row.ownerEmail}</p>}
                    <p className="mt-2 text-sm text-foreground">
                      {row.ticketTitle}
                      <span className="text-muted-foreground"> · emis {issuedOn(row.createdAt)}</span>
                    </p>
                    {row.workshops && (
                      <p className={`mt-1 text-xs font-semibold ${(row.entries?.extraWorkshops ?? 0) > 0 ? 'text-accent' : 'text-muted-foreground'}`}>
                        {workshopText(row)}
                      </p>
                    )}
                    <div className="mt-3 border-t border-border pt-3">
                      <TicketStatusToggle canReactivate={staff.role === 'admin'}
                        ticketId={row.id}
                        initialStatus={row.status}
                        allowed={row.entries?.allowed}
                        initialUsed={row.entries?.used}
                      />
                    </div>
                  </li>
                ))}
              </ul>

              {/* Tablets and desktop: the table. */}
              <div className="mimesiss-card hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th scope="col" className="text-left px-4 py-3 font-medium text-muted-foreground">#</th>
                        <th scope="col" className="text-left px-4 py-3 font-medium text-muted-foreground">Bilet</th>
                        <th scope="col" className="text-left px-4 py-3 font-medium text-muted-foreground">Utilizator</th>
                        <th scope="col" className="text-left px-4 py-3 font-medium text-muted-foreground">Emis</th>
                        <th scope="col" className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {items.map((row) => (
                        <tr key={row.id} className="hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-3 font-mono font-semibold">
                            <Link href={`/dashboard/moderator/tickets/${row.id}`} className="text-accent underline-offset-4 hover:underline">
                              {formatTicketNumber(row.ticketNumber)}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-foreground">{row.ticketTitle}</div>
                            <div className="text-xs text-muted-foreground capitalize">{row.category}</div>
                            {row.workshops && (
                              <div className={`mt-1 text-xs font-semibold ${(row.entries?.extraWorkshops ?? 0) > 0 ? 'text-accent' : 'text-muted-foreground'}`}>
                                {workshopText(row)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-foreground">{row.ownerName}</div>
                            {row.ownerEmail && <div className="text-xs text-muted-foreground">{row.ownerEmail}</div>}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">{issuedOn(row.createdAt)}</td>
                          <td className="px-4 py-3">
                            <TicketStatusToggle canReactivate={staff.role === 'admin'}
                              ticketId={row.id}
                              initialStatus={row.status}
                              allowed={row.entries?.allowed}
                              initialUsed={row.entries?.used}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {pages > 1 && (
            <nav aria-label="Paginare" className="flex items-center justify-between gap-2">
              {page > 1 ? (
                <Link href={pageHref(query, page - 1)} className="btn-secondary px-4" rel="prev">Înapoi</Link>
              ) : (
                <span className="btn-secondary px-4 opacity-55" aria-disabled="true">Înapoi</span>
              )}
              <p className="text-sm tabular-nums text-muted-foreground">
                Pagina {page} din {pages}
              </p>
              {page < pages ? (
                <Link href={pageHref(query, page + 1)} className="btn-secondary px-4" rel="next">Înainte</Link>
              ) : (
                <span className="btn-secondary px-4 opacity-55" aria-disabled="true">Înainte</span>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  )
}
