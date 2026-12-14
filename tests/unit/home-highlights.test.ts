import { describe, expect, it } from 'vitest'
import type { UpcomingEvent } from '@/lib/events'
import type { ProjectCard } from '@/lib/projects'
import { homeCards, homeHeroActions } from '@/lib/home-highlights'

const event = (overrides: Partial<UpcomingEvent>): UpcomingEvent => ({
  id: 'e1',
  title: 'MIMESISS 2027',
  projectTitle: 'MIMESISS',
  summary: '',
  href: '/congres',
  coverPositionX: 50,
  coverPositionY: 50,
  status: 'upcoming',
  ...overrides,
})

const project = (overrides: Partial<ProjectCard>): ProjectCard => ({
  slug: 'balul-bobocilor',
  title: 'Balul bobocilor',
  summary: '',
  kind: 'standard',
  span: '',
  href: '/proiecte/balul-bobocilor',
  ...overrides,
})

describe('homeHeroActions', () => {
  it('leads with the event that sells tickets and links its page second', () => {
    const actions = homeHeroActions([
      event({}),
      event({ id: 'path', title: 'PATH 2026', href: '/proiecte/path', action: { href: '/payment', label: 'Cumpără bilet' } }),
    ])
    expect(actions.primary).toEqual({ href: '/payment', label: 'Cumpără bilet · PATH 2026' })
    expect(actions.secondary).toEqual({ href: '/proiecte/path', label: 'Despre PATH 2026' })
  })

  it('points to the nearest event when nothing is on sale', () => {
    const actions = homeHeroActions([event({})])
    expect(actions.primary).toEqual({ href: '/congres', label: 'Vezi MIMESISS 2027' })
    expect(actions.secondary.href).toBe('/proiecte')
  })

  it('falls back to the projects page with no announced events', () => {
    expect(homeHeroActions([]).primary).toEqual({ href: '/proiecte', label: 'Descoperă proiectele' })
  })
})

describe('homeCards', () => {
  it('lists events first and skips projects that already have an edition', () => {
    const cards = homeCards(
      [event({}), event({ id: 'path', title: 'PATH 2026', projectTitle: 'Practical Abilities', href: '/proiecte/path' })],
      [
        project({ slug: 'mimesiss', title: 'MIMESISS', kind: 'congress', href: '/proiecte/mimesiss' }),
        project({ slug: 'path', title: 'PATH', href: '/proiecte/path' }),
        project({}),
      ],
    )
    expect(cards.map(card => card.id)).toEqual(['event-e1', 'event-path', 'project-balul-bobocilor'])
  })

  it('shows every project when no edition is announced', () => {
    expect(homeCards([], [project({})]).map(card => card.kind)).toEqual(['project'])
  })
})
