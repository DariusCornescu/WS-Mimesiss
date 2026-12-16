// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UpcomingEvent } from '@/lib/events'
import AssociationHome from '../../src/components/asociatie/AssociationHome'

vi.mock('next/image', () => ({
  default: ({ priority, fill, alt, ...props }: ComponentProps<'img'> & { priority?: boolean; fill?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} data-priority={priority ? 'true' : undefined} data-fill={fill ? 'true' : undefined} {...props} />
  ),
}))

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))

vi.mock('../../src/components/asociatie/PartnerMarquee', () => ({ default: () => null }))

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

afterEach(cleanup)

describe('AssociationHome', () => {
  it('gives the hero one primary action from the event on sale', () => {
    render(<AssociationHome projects={[]} events={[event({ status: 'active', action: { href: '/payment', label: 'Cumpără bilet' } })]} />)
    const hero = screen.getByRole('region', { name: /Împreună, dincolo/ })
    const links = within(hero).getAllByRole('link')
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/payment', '/congres'])
    expect(links[0]).toHaveTextContent('Cumpără bilet · MIMESISS 2027')
  })

  it('lists upcoming events in the "Ce urmează" row with a countdown for the next one', () => {
    render(<AssociationHome projects={[]} events={[
      event({ startDate: '2099-11-13T00:00:00.000Z' }),
      event({ id: 'e2', title: 'Balul bobocilor 2099', projectTitle: 'Balul bobocilor', href: '/proiecte/balul-bobocilor', startDate: '2099-12-01T00:00:00.000Z' }),
    ]} />)
    const row = screen.getByRole('list', { name: 'Ce urmează' })
    const items = within(row).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(within(items[0]).getByRole('link', { name: 'MIMESISS 2027' })).toHaveAttribute('href', '/congres')
    expect(within(items[0]).getByRole('timer', { name: 'Timp rămas până la MIMESISS 2027' })).toBeInTheDocument()
    expect(within(items[1]).queryByRole('timer')).not.toBeInTheDocument()
  })

  it('shows the empty state and the projects page as the hero action with nothing announced', () => {
    render(<AssociationHome projects={[]} events={[]} />)
    expect(screen.getByRole('heading', { name: 'Pregătim următoarele evenimente.' })).toBeInTheDocument()
    const hero = screen.getByRole('region', { name: /Împreună, dincolo/ })
    expect(within(hero).getAllByRole('link')[0]).toHaveAttribute('href', '/proiecte')
  })

  it('shows the four values under the hero and no contact call to action', () => {
    render(<AssociationHome projects={[]} events={[]} />)
    const values = screen.getByRole('list', { name: 'Valorile ASMM' })
    expect(within(values).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Medicină', 'Comunitate', 'Experiențe', 'Împreună'])
    expect(screen.queryByRole('heading', { name: 'Ai o idee? Construim împreună.' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Contactează-ne/ })).not.toBeInTheDocument()
  })
})
