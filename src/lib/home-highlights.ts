import type { UpcomingEvent } from '@/lib/events'
import type { ProjectCard } from '@/lib/projects'

export type HomeLink = { href: string; label: string }

/**
 * The single primary action of the home hero. An event that sells tickets
 * right now wins (its action already reflects `paymentsEnabled`); otherwise the
 * nearest announced event; with nothing announced, the projects page.
 */
export function homeHeroActions(events: UpcomingEvent[]): { primary: HomeLink; secondary: HomeLink } {
  const selling = events.find(event => event.action)
  if (selling?.action) {
    return {
      primary: { href: selling.action.href, label: `${selling.action.label} · ${selling.title}` },
      secondary: { href: selling.href, label: `Despre ${selling.title}` },
    }
  }
  const next = events[0]
  if (next) {
    return {
      primary: { href: next.href, label: `Vezi ${next.title}` },
      secondary: { href: '/proiecte', label: 'Toate proiectele' },
    }
  }
  return {
    primary: { href: '/proiecte', label: 'Descoperă proiectele' },
    secondary: { href: '/despre', label: 'Cunoaște asociația' },
  }
}

export type HomeCard =
  | { kind: 'event'; id: string; event: UpcomingEvent }
  | { kind: 'project'; id: string; project: ProjectCard }

/**
 * Cards for the "Ce urmează" row: announced editions first, in date order,
 * then the association's projects that have no edition in the list yet.
 * A congress edition links to /congres while its project card links to
 * /proiecte/mimesiss, so projects are matched by title as well as by link.
 */
export function homeCards(events: UpcomingEvent[], projects: ProjectCard[]): HomeCard[] {
  const covered = (project: ProjectCard) => events.some(event =>
    event.href === project.href ||
    event.projectTitle === project.title ||
    (project.kind === 'congress' && event.href === '/congres'))
  return [
    ...events.map(event => ({ kind: 'event' as const, id: `event-${event.id}`, event })),
    ...projects.filter(project => !covered(project)).map(project => ({ kind: 'project' as const, id: `project-${project.slug}`, project })),
  ]
}
