import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { FaCalendarAlt, FaClipboardList, FaPlus, FaUserPlus } from 'react-icons/fa'
import Link from 'next/link'
import { syncUserWithDatabase } from '@/lib/auth'
import type { User as UserType, Workshop as WorkshopType } from '@/types/models'
import connectDB from '@/lib/mongodb'
import { Workshop } from '@/models'
import WorkshopAdminRow from '@/components/admin/WorkshopAdminRow'
import { DownloadReportButton } from '@/components/admin/DownloadReportButton'
import RecountParticipantsButton from '@/components/admin/RecountParticipantsButton'
import SyncPathWorkshopsButton from '@/components/admin/SyncPathWorkshopsButton'
import PageIntro from '@/components/ui/PageIntro'
import { registrationsByWorkshop } from '@/lib/workshop-registrations'
import { pathWorkshops } from '@/lib/path-project'

/** PATH workshops carry a slug; everything else belongs to the congress editions. */
const PATH_FILTER = { pathSlug: { $type: 'string' as const } }
const CONGRESS_FILTER = { pathSlug: { $not: { $type: 'string' as const } } }

const tabClass = (current: boolean) => `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${current ? 'border-secondary bg-secondary text-secondary-foreground' : 'border-border bg-background text-foreground hover:bg-muted'}`

export default async function AdminWorkshopsPage({ searchParams }: { searchParams: Promise<{ grup?: string }> }) {
  const clerkUser = await currentUser()

  if (!clerkUser) {
    redirect('/auth/login')
  }

  // Sync user and check if admin
  const user: UserType = await syncUserWithDatabase(clerkUser)

  if (user.role !== 'admin') {
    redirect('/unauthorized')
  }

  await connectDB()

  // PATH and the congress are listed apart; PATH is shown first.
  const showCongress = (await searchParams).grup === 'congres'
  const [found, pathCount, congressCount] = await Promise.all([
    Workshop.find(showCongress ? CONGRESS_FILTER : PATH_FILTER).sort({ date: 1 }).lean() as unknown as Promise<(WorkshopType & { pathSlug?: string })[]>,
    Workshop.countDocuments(PATH_FILTER),
    Workshop.countDocuments(CONGRESS_FILTER),
  ])
  // PATH follows the organisers' programme, not the order of creation.
  const programmeOrder = new Map(pathWorkshops.map((workshop, index) => [workshop.slug, index]))
  const position = (workshop: { pathSlug?: string }) => programmeOrder.get(workshop.pathSlug ?? '') ?? Infinity
  const workshops = showCongress ? found : [...found].sort((a, b) => position(a) - position(b))

  // The admin is authorized once above; registrations and their users for
  // every workshop then load in two queries instead of an auth check and
  // three queries per workshop.
  const workshopIds = workshops.map(workshop => workshop._id?.toString() || workshop.id || '')
  const registrationsById = await registrationsByWorkshop(workshopIds)
  const workshopsWithRegistrations = workshops.map((workshop, index) => ({
    workshop: JSON.parse(JSON.stringify(workshop)),
    registrations: JSON.parse(JSON.stringify(registrationsById.get(workshopIds[index]) ?? [])),
  }))

  return (
    <div className="space-y-6">
      <PageIntro
        eyebrow="Administrare · Workshop-uri"
        title="Gestionare workshop-uri"
        description="Creează activități, urmărește înscrierile și gestionează prezența participanților."
        actions={
          <>
            <Link
              href="/admin/workshops/assign"
              className="w-full sm:w-auto inline-flex min-h-11 items-center justify-center rounded-md border border-secondary/40 bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground shadow-sm transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <FaUserPlus aria-hidden="true" className="mr-2 h-4 w-4" />
              Alocare manuală
            </Link>
            <Link
              href="/admin/workshops/new"
              className="w-full sm:w-auto inline-flex min-h-11 items-center justify-center rounded-md border border-accent/50 bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <FaPlus aria-hidden="true" className="mr-2 h-4 w-4" />
              Workshop nou
            </Link>
            <DownloadReportButton />
          </>
        }
      />

      <nav aria-label="Grupuri de activități" className="flex flex-wrap items-center gap-2">
        <Link href="/admin/workshops" aria-current={showCongress ? undefined : 'page'} className={tabClass(!showCongress)}>
          PATH <span className="tabular-nums opacity-80">{pathCount}</span>
        </Link>
        <Link href="/admin/workshops?grup=congres" aria-current={showCongress ? 'page' : undefined} className={tabClass(showCongress)}>
          Congres <span className="tabular-nums opacity-80">{congressCount}</span>
        </Link>
        {!showCongress && (
          <Link href="/admin/path" className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-accent underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <FaClipboardList aria-hidden="true" className="h-4 w-4" />
            Participanții pe fiecare workshop
          </Link>
        )}
      </nav>

      <section aria-labelledby="workshops-list-title" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Activități configurate</p>
            <h2 id="workshops-list-title" className="mt-1 text-xl font-semibold text-foreground">
              {showCongress ? 'Workshop-uri și conferințe de congres' : 'Workshopuri PATH'}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            {workshopsWithRegistrations.length}{' '}
            {workshopsWithRegistrations.length === 1 ? 'activitate' : 'activități'}
          </p>
        </div>

        {workshopsWithRegistrations.length > 0 ? (
          <ul className="space-y-4">
            {workshopsWithRegistrations.map(({ workshop, registrations }) => (
              <WorkshopAdminRow
                key={workshop._id?.toString() || workshop.id || ''}
                workshop={workshop}
                registrations={registrations}
              />
            ))}
          </ul>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-card/70 px-6 py-12 text-center">
            <FaCalendarAlt aria-hidden="true" className="mx-auto h-12 w-12 text-accent/70" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">Niciun workshop configurat</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              Creează prima activitate pentru a începe gestionarea programului și a înscrierilor.
            </p>
            <Link
              href="/admin/workshops/new"
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <FaPlus aria-hidden="true" className="mr-2 h-4 w-4" />
              Workshop nou
            </Link>
          </div>
        )}
      </section>

      <div className="flex flex-wrap justify-start gap-3 sm:justify-end">
        <SyncPathWorkshopsButton />
        <RecountParticipantsButton />
      </div>
    </div>
  )
}
