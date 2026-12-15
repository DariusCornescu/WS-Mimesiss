// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CongressInfo from '../../src/components/asociatie/CongressInfo'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))

afterEach(cleanup)

describe('CongressInfo', () => {
  it('shows no buy buttons and an archive note between editions, even with payments on elsewhere', () => {
    render(<CongressInfo salesOpen={false} activeTicket={{ price: 150 }} passiveTicket={{ price: 100 }} />)

    expect(screen.queryByRole('link', { name: 'Cumpără bilet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Înregistrează-te acum' })).not.toBeInTheDocument()
    expect(screen.getByText(/Arhivă · Informațiile de pe această pagină/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informații MIMESISS')
  })

  it('offers a buy button only for the participation type whose ticket is enabled', () => {
    render(<CongressInfo salesOpen editionTitle="MIMESISS 2026" activeTicket={{ price: 150 }} />)

    // One in the active card, one in the closing call to action.
    const links = screen.getAllByRole('link', { name: 'Cumpără bilet' })
    expect(links).toHaveLength(2)
    links.forEach(link => expect(link).toHaveAttribute('href', '/payment'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informații MIMESISS 2026')
    expect(screen.queryByText(/Arhivă ·/)).not.toBeInTheDocument()
  })

  it('labels free tickets instead of rendering a stray 0', () => {
    const { container } = render(<CongressInfo salesOpen editionTitle="MIMESISS 2026" passiveTicket={{ price: 0 }} />)

    expect(screen.getByText('Gratuit')).toBeInTheDocument()
    expect([...container.querySelectorAll('div')].some(div => div.textContent === '0')).toBe(false)
  })

  it('points the programme link at the programme page and contacts the association address', () => {
    render(<CongressInfo salesOpen={false} />)

    expect(screen.getByRole('link', { name: 'Vezi programul' })).toHaveAttribute('href', '/congres/program')
    expect(screen.getByRole('link', { name: 'office.asmm@gmail.com' })).toHaveAttribute('href', 'mailto:office.asmm@gmail.com')
  })
})
