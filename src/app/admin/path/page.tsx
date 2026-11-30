import type { Metadata } from 'next'
import { FaDownload, FaMapMarkerAlt, FaRegClock } from 'react-icons/fa'
import { requireRoleOrRedirect } from '@/lib/auth'
import { getPathRoster, getRegistrationLogSummary } from '@/lib/path-registrations'
import { rosterName, rosterStamp, type RosterWorkshop } from '@/lib/path-roster'
import PageIntro from '@/components/ui/PageIntro'
import BackfillRegistrationLogButton from '@/components/admin/BackfillRegistrationLogButton'

export const metadata: Metadata = { title: 'Înscrieri PATH' }

const downloadClass = 'inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function WorkshopRoster({ workshop }: { workshop: RosterWorkshop }) {
  const taken = workshop.participants.length
  const full = workshop.seats !== null && taken >= workshop.seats
  return (
    <li>
      <details className="overflow-hidden rounded-xl border border-border/60 bg-card/90">
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 p-4 transition-colors hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:px-6">
          {workshop.number !== null && <span className="text-xs font-bold tracking-[0.14em] text-accent">WS {workshop.number}</span>}
          <h3 className="min-w-0 flex-1 basis-64 text-base font-semibold text-foreground">{workshop.title}</h3>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {workshop.time && <span className="inline-flex items-center gap-1.5"><FaRegClock aria-hidden="true" className="h-3 w-3" />{workshop.time}</span>}
            {workshop.location && <span className="inline-flex items-center gap-1.5"><FaMapMarkerAlt aria-hidden="true" className="h-3 w-3" />{workshop.location}</span>}
          </span>
          <span className={`rounded-full border px-3 py-1 text-sm font-semibold tabular-nums ${full ? 'border-accent bg-accent/15 text-accent' : 'border-border bg-background/40 text-foreground'}`}>
            {workshop.seats === null ? `${taken} · nepublicat` : `${taken}/${workshop.seats}${full ? ' · complet' : ''}`}
          </span>
        </summary>
        <div className="border-t border-border/60">
          {taken === 0 ? (
            <p className="px-4 py-5 text-sm text-muted-foreground sm:px-6">Niciun participant încă.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <caption className="sr-only">Participanții la {workshop.title}, în ordinea în care au ales</caption>
                <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold sm:pl-6">Nr.</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Nume</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Email</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Telefon</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Instituție</th>
                    <th scope="col" className="px-4 py-3 font-semibold sm:pr-6">Ales la</th>
                  </tr>
                </thead>
                <tbody>
                  {workshop.participants.map((participant, index) => (
                    <tr key={participant.clerkId} className="border-t border-border/40">
                      <td className="px-4 py-3 tabular-nums text-muted-foreground sm:pl-6">{index + 1}</td>
                      <th scope="row" className="px-4 py-3 font-medium text-foreground">{rosterName(participant)}</th>
                      <td className="px-4 py-3">
                        {participant.email
                          ? <a href={`mailto:${participant.email}`} className="break-all text-muted-foreground underline-offset-4 hover:text-accent hover:underline">{participant.email}</a>
                          : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{participant.phone || '—'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{[participant.institution, participant.studyUnit].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted-foreground sm:pr-6">{rosterStamp(participant.chosenAt) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </details>
    </li>
  )
}

export default async function AdminPathRegistrationsPage() {
  await requireRoleOrRedirect('admin')
  const [roster, history] = await Promise.all([getPathRoster(), getRegistrationLogSummary()])

  const choices = roster.reduce((total, workshop) => total + workshop.participants.length, 0)
  const people = new Set(roster.flatMap(workshop => workshop.participants.map(participant => participant.clerkId))).size
  const seats = roster.reduce((total, workshop) => total + (workshop.seats ?? 0), 0)
  const days = [...new Set(roster.map(workshop => workshop.dayLabel))]

  return (
    <div className="space-y-6">
      <PageIntro
        eyebrow="Administrare · PATH"
        title="Înscrieri PATH"
        description="Cine a ales fiecare workshop, în ordinea programului. Deschide un workshop ca să-i vezi participanții, în ordinea în care au ales."
        actions={
          <>
            <a href="/api/admin/path-registrations" className={downloadClass}>
              <FaDownload aria-hidden="true" className="mr-2 h-4 w-4" />
              Descarcă înscrierile (CSV)
            </a>
            <a href="/api/admin/path-registrations?jurnal=1" className={downloadClass}>
              <FaDownload aria-hidden="true" className="mr-2 h-4 w-4" />
              Descarcă jurnalul (CSV)
            </a>
          </>
        }
      />

      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ['Alegeri făcute', `${choices} din ${seats} locuri`],
          ['Participanți care au ales', String(people)],
          ['Rânduri în jurnal', history.latestAt ? `${history.count} · ultimul la ${rosterStamp(history.latestAt)}` : String(history.count)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border/60 bg-card/90 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      {days.map(day => (
        <section key={day ?? 'unscheduled'} aria-labelledby={`roster-${day ?? 'unscheduled'}`} className="space-y-3">
          <h2 id={`roster-${day ?? 'unscheduled'}`} className="text-xl font-semibold text-foreground">{day ?? 'Fără zi stabilită'}</h2>
          <ul className="space-y-3">
            {roster.filter(workshop => workshop.dayLabel === day).map(workshop => <WorkshopRoster key={workshop.slug} workshop={workshop} />)}
          </ul>
        </section>
      ))}

      <section aria-labelledby="roster-history" className="space-y-3 rounded-xl border border-border/60 bg-card/90 p-4 sm:p-6">
        <h2 id="roster-history" className="text-lg font-semibold text-foreground">Jurnalul înscrierilor</h2>
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
          Fiecare înscriere, renunțare, scoatere de către un administrator și ștergere de workshop lasă un rând în jurnal. Rândurile nu se modifică și nu se șterg, deci rămân chiar dacă înscrierea sau workshopul dispare. Înscrierile făcute înainte să existe jurnalul se copiază cu butonul de mai jos; îl poți apăsa oricând, nu dublează nimic.
        </p>
        <BackfillRegistrationLogButton />
      </section>
    </div>
  )
}
