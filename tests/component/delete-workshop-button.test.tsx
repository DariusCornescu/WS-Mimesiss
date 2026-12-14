// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ deleteWorkshop: vi.fn() }))

vi.mock('@/app/admin/workshops/actions', () => ({ deleteWorkshop: mocks.deleteWorkshop }))

import DeleteWorkshopButton from '../../src/components/admin/DeleteWorkshopButton'

beforeEach(() => {
  mocks.deleteWorkshop.mockReset()
})

describe('DeleteWorkshopButton', () => {
  it('states how many registrations the delete removes', async () => {
    const user = userEvent.setup()
    render(<DeleteWorkshopButton workshopId="w1" workshopTitle="Sutura" registrationCount={18} />)

    await user.click(screen.getByRole('button', { name: 'Șterge' }))

    expect(screen.getByText(/18 participanți înscriși vor fi eliminați/)).toBeInTheDocument()
    expect(mocks.deleteWorkshop).not.toHaveBeenCalled()
  })

  it('shows the error the action returns', async () => {
    mocks.deleteWorkshop.mockResolvedValue({ success: false, error: 'Workshopul nu a fost găsit. Reîncarcă pagina.' })
    const user = userEvent.setup()
    render(<DeleteWorkshopButton workshopId="w1" workshopTitle="Sutura" registrationCount={0} />)

    await user.click(screen.getByRole('button', { name: 'Șterge' }))
    expect(screen.getByText(/Nu are participanți înscriși/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Da, șterge' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Workshopul nu a fost găsit. Reîncarcă pagina.')
  })
})
