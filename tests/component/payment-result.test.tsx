// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PaymentResult from '../../src/components/payments/PaymentResult'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => <a href={href} {...props}>{children}</a>,
}))

afterEach(cleanup)

describe('PaymentResult', () => {
  it('lists the issued ticket numbers and leads with the wallet', () => {
    render(
      <PaymentResult
        variant="success"
        title="Biletul tău este pregătit"
        description="Plata a fost confirmată."
        ticketNumbers={['0042', '0043']}
        actions={[
          { href: '/dashboard/tickets', label: 'Deschide biletele' },
          { href: '/congres/workshops', label: 'Alege workshopurile', variant: 'secondary' },
        ]}
      />,
    )
    expect(screen.getByRole('status')).toHaveAttribute('data-state', 'success')
    const list = screen.getByRole('list', { name: 'Numerele biletelor' })
    expect(list).toHaveTextContent('#0042')
    expect(list).toHaveTextContent('#0043')
    const [primary, secondary] = screen.getAllByRole('link')
    expect(primary).toHaveAttribute('href', '/dashboard/tickets')
    expect(primary).toHaveClass('btn-primary')
    expect(secondary).toHaveAttribute('href', '/congres/workshops')
    expect(secondary).toHaveClass('btn-secondary')
  })

  it('announces failures as alerts without a ticket list', () => {
    render(
      <PaymentResult
        variant="cancelled"
        title="Plata nu a fost finalizată"
        description="Nu ți-a fost retrasă nicio sumă."
        actions={[{ href: '/payment', label: 'Încearcă din nou' }]}
      />,
    )
    expect(screen.getByRole('alert')).toHaveAccessibleName('Plata nu a fost finalizată')
    expect(screen.queryByRole('list')).toBeNull()
  })
})
