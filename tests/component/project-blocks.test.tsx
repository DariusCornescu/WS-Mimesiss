// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProjectBlocks from '../../src/components/asociatie/ProjectBlocks'
import { emptyBlock, type BlockOf, type ProjectBlock } from '../../src/lib/project-blocks'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ fill, alt, ...props }: ComponentProps<'img'> & { fill?: boolean }) => <img alt={alt} data-fill={fill ? 'true' : undefined} {...props} />,
}))
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))

afterEach(cleanup)

const filled: ProjectBlock[] = [
  { ...emptyBlock('facts'), title: 'Pe scurt', items: [{ label: 'Când', value: '14 martie' }, { label: 'Unde', value: '' }] } as BlockOf<'facts'>,
  { ...emptyBlock('text'), title: 'Despre', body: 'Primul paragraf.\n\nAl doilea paragraf.' } as BlockOf<'text'>,
  { ...emptyBlock('schedule'), title: 'Program', days: [{ label: 'Vineri', rows: [{ time: '09:00', title: 'Deschidere', note: 'Aula' }, { time: '10:00', title: '', note: '' }] }] } as BlockOf<'schedule'>,
  { ...emptyBlock('people'), title: 'Echipa', people: [{ name: 'Ana Pop', role: 'Coordonator', image: '' }] } as BlockOf<'people'>,
  { ...emptyBlock('faq'), title: 'Întrebări', items: [{ question: 'Unde parchez?', answer: 'În curte.' }] } as BlockOf<'faq'>,
  { ...emptyBlock('cta'), title: 'Rezervă-ți locul', label: 'Cumpără bilet', href: '/payment' } as BlockOf<'cta'>,
  emptyBlock('highlights'),
]

describe('ProjectBlocks', () => {
  it('renders filled blocks as labelled sections and skips empty ones', () => {
    render(<ProjectBlocks blocks={filled} />)
    for (const name of ['Pe scurt', 'Despre', 'Program', 'Echipa', 'Întrebări', 'Rezervă-ți locul']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
    expect(screen.getAllByRole('region')).toHaveLength(6)
    expect(screen.queryByText('Unde')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Program' })).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('Al doilea paragraf.')).toBeInTheDocument()
    expect(screen.getByText('AP')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cumpără bilet' })).toHaveAttribute('href', '/payment')
  })

  it('opens external buttons in a new tab and says so', () => {
    render(<ProjectBlocks blocks={[{ ...emptyBlock('cta'), label: 'Formular', href: 'https://forms.example.org/x' } as BlockOf<'cta'>]} />)
    const link = screen.getByRole('link', { name: /Formular.*filă nouă/ })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows partners and album photos only when the page provides them', () => {
    const blocks = [emptyBlock('partners'), { ...emptyBlock('gallery'), title: 'Galerie', albumId: '0123456789abcdef01234567' } as BlockOf<'gallery'>]
    const { rerender } = render(<ProjectBlocks blocks={blocks} />)
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    rerender(<ProjectBlocks blocks={blocks} partners={[{ id: 'p', name: 'Spitalul X', logo: '/p.png' }]} albums={{ '0123456789abcdef01234567': { id: '0123456789abcdef01234567', title: 'Bal 2026', photos: [{ url: '/a.jpg', alt: 'Sala' }] } }} />)
    expect(screen.getByRole('img', { name: 'Spitalul X' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Sala' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Bal 2026/ })).toHaveAttribute('href', '/congres/gallery/0123456789abcdef01234567')
  })

  it('renders nothing for an empty page', () => {
    const { container } = render(<ProjectBlocks blocks={[emptyBlock('text')]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
