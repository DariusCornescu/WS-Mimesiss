// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Workshop } from '../../src/types/models'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/app/admin/workshops/actions', () => ({ removeUserFromWorkshop: vi.fn(), deleteWorkshop: vi.fn() }))

import WorkshopAdminRow from '../../src/components/admin/WorkshopAdminRow'

const workshop = {
  _id: 'w1', title: 'Sutura', description: 'Tehnici de bază.', wsType: 'workshop',
  maxParticipants: 20, currentParticipants: 20, date: new Date('2026-03-01'), time: '10:00',
} as unknown as Workshop

describe('WorkshopAdminRow', () => {
  it('announces seat use as a meter', () => {
    render(<ul><WorkshopAdminRow workshop={workshop} registrations={[]} /></ul>)
    const meter = screen.getByRole('meter', { name: 'Locuri ocupate' })
    expect(meter).toHaveAttribute('aria-valuenow', '20')
    expect(meter).toHaveAttribute('aria-valuemax', '20')
    expect(meter).toHaveAttribute('aria-valuetext', '20 din 20 locuri ocupate, complet')
  })

  it('shows no meter for an unlimited conference', () => {
    render(<ul><WorkshopAdminRow workshop={{ ...workshop, wsType: 'conferinta' } as Workshop} registrations={[]} /></ul>)
    expect(screen.queryByRole('meter')).not.toBeInTheDocument()
    expect(screen.getByText('20 (nelimitat)')).toBeInTheDocument()
  })
})
