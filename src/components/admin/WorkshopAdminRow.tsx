'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import {
  FaCheckCircle,
  FaChevronDown,
  FaChevronUp,
  FaLink,
  FaTimesCircle,
} from 'react-icons/fa'
import type { UserWithAttendance, Workshop } from '@/types/models'
import DeleteWorkshopButton from '@/components/admin/DeleteWorkshopButton'
import { RemoveUserButton } from '@/components/admin/RemoveUserButton'

/** Occupied seats as a meter, so the fill level is announced and not only drawn. */
function SeatMeter({ taken, capacity }: { taken: number; capacity: number }) {
  const max = Math.max(capacity, 0)
  const value = Math.min(taken, max)
  const full = max > 0 && taken >= max
  const percent = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div className="flex items-center gap-3">
      <div
        role="meter"
        aria-label="Locuri ocupate"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${taken} din ${max} locuri ocupate${full ? ', complet' : ''}`}
        data-full={full ? '' : undefined}
        className="h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-accent data-[full]:bg-warning" data-full={full ? '' : undefined} style={{ width: `${percent}%` }} />
      </div>
      <span className="whitespace-nowrap tabular-nums">{taken}/{max}</span>
    </div>
  )
}

interface WorkshopAdminRowProps {
  registrations: UserWithAttendance[]
  workshop: Workshop
}

export default function WorkshopAdminRow({ workshop, registrations }: WorkshopAdminRowProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const registrationsId = useId()
  const workshopId = workshop._id?.toString() || workshop.id || ''
  const registrationCount = registrations.length

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card">
      <article aria-labelledby={`workshop-${workshopId}`}>
        <div className="p-4 sm:p-6">
          <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={`workshop-${workshopId}`} className="text-lg font-semibold text-foreground sm:text-xl">
                  {workshop.title}
                </h2>
                <span className="inline-flex min-h-7 items-center rounded-full border border-accent/30 bg-accent/10 px-3 text-xs font-semibold uppercase tracking-wide text-accent">
                  {workshop.wsType || 'N/A'}
                </span>
                {workshop.url && (
                  <Link
                    href={workshop.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Deschide pagina workshop-ului ${workshop.title} într-o filă nouă`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-accent transition-colors hover:bg-accent/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <FaLink aria-hidden="true" className="h-4 w-4" />
                  </Link>
                )}
              </div>
              <p className="mt-2 line-clamp-3 max-w-3xl text-sm leading-6 text-muted-foreground lg:line-clamp-none">
                {workshop.description}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 lg:justify-end">
              <Link
                href={`/admin/workshops/edit/${workshopId}`}
                aria-label={`Editează ${workshop.title}`}
                className="btn-secondary min-h-11 flex-1 text-sm lg:flex-none"
              >
                Editează
              </Link>
              <DeleteWorkshopButton workshopId={workshopId} workshopTitle={workshop.title} registrationCount={registrationCount} />
            </div>
          </header>

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 xl:grid-cols-4">
            {workshop.date && (
              <div className="min-w-0">
                <dt className="text-muted-foreground">Data</dt>
                <dd className="mt-0.5 break-words text-foreground">
                  {new Date(workshop.date).toLocaleDateString('ro-RO')} la {workshop.time}
                </dd>
              </div>
            )}
            {workshop.location && (
              <div className="min-w-0">
                <dt className="text-muted-foreground">Locație</dt>
                <dd className="mt-0.5 break-words text-foreground">{workshop.location}</dd>
              </div>
            )}
            {workshop.instructor && (
              <div className="min-w-0">
                <dt className="text-muted-foreground">Instructor</dt>
                <dd className="mt-0.5 break-words text-foreground">{workshop.instructor}</dd>
              </div>
            )}
            <div className="col-span-2 min-w-0 sm:col-span-3 xl:col-span-1">
              <dt className="text-muted-foreground">Participanți</dt>
              <dd className="mt-0.5 text-foreground">
                {workshop.wsType === 'conferinta'
                  ? `${workshop.currentParticipants || 0} (nelimitat)`
                  : <SeatMeter taken={workshop.currentParticipants || 0} capacity={workshop.maxParticipants} />}
              </dd>
            </div>
          </dl>
        </div>

        <div className="border-t border-border/60 bg-background/20 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setIsExpanded((expanded) => !expanded)}
            aria-expanded={isExpanded}
            aria-controls={registrationsId}
            className="flex min-h-11 w-full items-center justify-between gap-4 rounded-md px-3 py-2 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span>Participanți înregistrați ({registrationCount})</span>
            {isExpanded ? (
              <FaChevronUp aria-hidden="true" className="h-4 w-4 flex-none text-accent" />
            ) : (
              <FaChevronDown aria-hidden="true" className="h-4 w-4 flex-none text-accent" />
            )}
          </button>

          {isExpanded && (
            <div id={registrationsId} className="pb-3 pt-2">
              {registrationCount > 0 ? (
                <ul className="grid gap-3 lg:grid-cols-2">
                  {registrations.map((user) => {
                    const userName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email

                    return (
                      <li key={user._id} className="rounded-lg border border-border/60 bg-card p-4">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">{userName}</p>
                            <a
                              href={`mailto:${user.email}`}
                              className="mt-1 inline-block break-all text-sm text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
                            >
                              {user.email}
                            </a>
                            <div className="mt-3">
                              {user.attendance?.confirmed ? (
                                <span className="inline-flex items-center gap-2 rounded-full border border-secondary/35 bg-secondary/10 px-3 py-1 text-xs font-semibold text-secondary">
                                  <FaCheckCircle aria-hidden="true" className="h-4 w-4" />
                                  Prezență confirmată
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-semibold text-muted-foreground">
                                  <FaTimesCircle aria-hidden="true" className="h-4 w-4" />
                                  Prezență neconfirmată
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-start gap-2 sm:justify-end">
                            <Link
                              href={`/admin/attendance/${user.clerkId}`}
                              className="inline-flex min-h-11 items-center justify-center rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                              Gestionează prezența
                            </Link>
                            <RemoveUserButton
                              userId={user.clerkId}
                              workshopId={workshopId}
                              userName={userName}
                            />
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Niciun participant înregistrat.
                </p>
              )}
            </div>
          )}
        </div>
      </article>
    </li>
  )
}
