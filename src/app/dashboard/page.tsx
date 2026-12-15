import { currentUser } from '@clerk/nextjs/server'
import { FaChevronRight } from 'react-icons/fa'
import Link from 'next/link'
import { syncUserWithDatabase } from '@/lib/auth'
import { getAppSettings } from '@/lib/settings'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, Payment, Registration } from '@/models'
import ProfilePurchaseReminder from '@/components/ProfilePurchaseReminder'
import { missingPurchaseDetails } from '@/lib/registration-profile'
import { registrationState, roleLabel, sortByWorkshopDate, userTypeLabel } from '@/lib/dashboard-display'
import { entriesForTickets } from '@/lib/ticket-entitlements'
import { getMyRegistrations } from '@/app/congres/workshops/actions'
import { attendanceStatus, EVENT_LABELS, holderName, orderPasses, personalPass, ticketPass, type WalletPass } from '@/lib/wallet'
import Wallet from '@/components/wallet/Wallet'
import { PATH_CHOICE_HREF, PATH_HREF } from '@/lib/path-project'

const linkRow = 'flex min-h-12 items-center justify-between gap-3 px-4 text-base font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none'

export default async function DashboardPage() {
  const clerkUser = await currentUser()

  if (!clerkUser) return null

  const user = await syncUserWithDatabase(clerkUser)
  const appSettings = await getAppSettings()
  const isBallMode = appSettings?.eventMode === 'ball'
  // PATH choices live in the account while choosing is open; otherwise the programme page.
  const workshopsHref = appSettings?.globalRegistrationEnabled ? PATH_CHOICE_HREF : PATH_HREF

  await connectDB()
  // Cancelled tickets stay on the tickets page, not in the stack.
  const [liveTickets, hasRegistration, hasPayment, listedPaymentIds, registrations] = await Promise.all([
    IssuedTicket.find({ clerkId: user.clerkId, status: { $ne: 'cancelled' } }).sort({ ticketNumber: 1 }).lean(),
    Registration.exists({ userId: user.clerkId }).then(Boolean),
    Payment.exists({ clerkId: user.clerkId, status: 'completed' }).then(Boolean),
    Payment.find({ clerkId: user.clerkId, status: { $in: ['completed', 'refunded'] } }).distinct('_id'),
    isBallMode ? Promise.resolve([] as Awaited<ReturnType<typeof getMyRegistrations>>) : getMyRegistrations(),
  ])
  const attendance = attendanceStatus({ registration: hasRegistration, liveTicket: liveTickets.length > 0, payment: hasPayment })
  // Same rule as the tickets page: a workshop ticket shows only under a
  // completed or refunded payment.
  const paymentIds = new Set(listedPaymentIds.map(String))
  const issuedTickets = liveTickets.filter(ticket => ticket.category === 'ball' || paymentIds.has(ticket.paymentId))

  const holder = holderName(user)
  const entriesByTicket = await entriesForTickets(issuedTickets)
  const categoryById = new Map(issuedTickets.map(ticket => [String(ticket._id), ticket.category]))
  const ticketPasses: WalletPass[] = issuedTickets.map(ticket =>
    ticketPass(ticket, { holder, eventLabel: EVENT_LABELS[ticket.category], entries: entriesByTicket.get(String(ticket._id)) }),
  )
  const passes = orderPasses(
    [...ticketPasses, personalPass(attendance, user.clerkId, holder)].filter((pass): pass is WalletPass => pass !== null),
    isBallMode,
    pass => categoryById.get(pass.id) ?? null,
  )

  const upcoming = sortByWorkshopDate(registrations)
    .filter(registration => {
      const state = registrationState(registration)
      return state === 'upcoming' || state === 'confirmed'
    })
    .slice(0, 3)

  const greetingName = user.firstName?.trim() || clerkUser.firstName || clerkUser.emailAddresses?.[0]?.emailAddress
  const typeLabel = userTypeLabel(user.userType)

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Contul meu</p>
        <h1 className="mt-2">Bună, {greetingName}</h1>
      </header>

      {appSettings?.paymentsEnabled && <ProfilePurchaseReminder missing={missingPurchaseDetails(user)} />}

      <section aria-labelledby="ticket-heading" className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 id="ticket-heading" className="text-xl font-semibold text-foreground">
            {passes.length > 1 ? 'Biletele tale' : 'Biletul tău'}
          </h2>
          {(passes.length > 0 || hasPayment) && (
            <Link href="/dashboard/tickets" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent underline-offset-4 hover:underline">
              Toate biletele
              <FaChevronRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>

        {passes.length > 0 ? (
          <>
            <Wallet passes={passes} />
            {ticketPasses.length === 0 && appSettings?.paymentsEnabled && !hasPayment && (
              <p className="text-sm leading-6 text-muted-foreground">
                Pentru intrarea la eveniment ai nevoie de bilet. <Link href="/payment" className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">Cumpără bilet</Link>
              </p>
            )}
          </>
        ) : attendance === 'ticket' ? (
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-semibold text-foreground">Plata ta este înregistrată</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Biletul apare aici, gata de arătat la intrare, imediat ce plata este confirmată.
            </p>
          </div>
        ) : appSettings?.paymentsEnabled ? (
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-semibold text-foreground">Nu ai încă bilet</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Cumpără-l acum; apare aici, gata de arătat la intrare.
            </p>
            <Link href="/payment" className="btn-primary mt-4 w-full sm:w-auto">
              Cumpără bilet
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="font-semibold text-foreground">Nu ai încă bilet</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Vânzarea biletelor este închisă momentan. Biletele cumpărate apar aici.
            </p>
          </div>
        )}
      </section>

      {!isBallMode && (
        <section aria-labelledby="registrations-heading" className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h2 id="registrations-heading" className="text-xl font-semibold text-foreground">Înscrierile mele</h2>
            {registrations.length > 0 && (
              <Link href="/dashboard/registrations" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent underline-offset-4 hover:underline">
                Toate ({registrations.length})
                <FaChevronRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>
          {upcoming.length > 0 ? (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {upcoming.map(registration => (
                <li key={registration._id} className="px-4 py-3">
                  <p className="font-medium text-foreground">{registration.workshop.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {registration.workshop.date
                      ? new Date(registration.workshop.date).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })
                      : 'Data se anunță'}
                    {registration.workshop.time && `, ora ${registration.workshop.time}`}
                    {registration.workshop.location && ` · ${registration.workshop.location}`}
                    {registration.attendance?.confirmed && ' · prezență confirmată'}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="text-sm leading-6 text-muted-foreground">
                {registrations.length > 0 ? 'Nu ai înscrieri viitoare.' : 'Nu te-ai înscris încă la niciun workshop.'}
              </p>
              <Link href={workshopsHref} className="btn-secondary mt-4 w-full sm:w-auto">
                Vezi workshopurile
              </Link>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="profile-heading" className="space-y-3">
        <h2 id="profile-heading" className="text-xl font-semibold text-foreground">Profil</h2>
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">Email</dt>
              <dd className="mt-0.5 truncate text-sm text-foreground">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Tip utilizator</dt>
              <dd className="mt-0.5 text-sm text-foreground">{typeLabel ?? <span className="text-warning">Necompletat</span>}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Rol</dt>
              <dd className="mt-0.5 text-sm text-foreground">{roleLabel(user.role)}</dd>
            </div>
          </dl>
          <nav aria-label="Contul meu" className="divide-y divide-border border-t border-border">
            <Link href="/dashboard/profile" className={linkRow}>
              Editează profilul
              <FaChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </Link>
            {!isBallMode && (
              <Link href={workshopsHref} className={linkRow}>
                Workshopuri
                <FaChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </Link>
            )}
            {user.role === 'admin' && (
              <Link href="/admin" className={linkRow}>
                Panou admin
                <FaChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </Link>
            )}
          </nav>
        </div>
      </section>
    </div>
  )
}
