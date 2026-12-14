// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ deleteProject: vi.fn(), refresh: vi.fn() }))

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }))
vi.mock('@/app/admin/proiecte/actions', () => ({ deleteProject: mocks.deleteProject }))

import DeleteProjectButton from '../../src/components/admin/DeleteProjectButton'

beforeEach(() => {
  mocks.deleteProject.mockReset()
  mocks.refresh.mockReset()
})

describe('DeleteProjectButton', () => {
  it('asks for confirmation before deleting and states the consequence', async () => {
    const user = userEvent.setup()
    render(<DeleteProjectButton id="p1" title="Cortul IMM" isPublished />)

    await user.click(screen.getByRole('button', { name: 'Șterge proiectul Cortul IMM' }))

    expect(mocks.deleteProject).not.toHaveBeenCalled()
    expect(screen.getByText(/va dispărea imediat de pe site/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Da, șterge' })).toHaveFocus()
  })

  it('cancels without deleting', async () => {
    const user = userEvent.setup()
    render(<DeleteProjectButton id="p1" title="Cortul IMM" isPublished={false} />)

    await user.click(screen.getByRole('button', { name: 'Șterge proiectul Cortul IMM' }))
    await user.click(screen.getByRole('button', { name: 'Anulează' }))

    expect(mocks.deleteProject).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Șterge proiectul Cortul IMM' })).toBeInTheDocument()
  })

  it('shows the error the action returns', async () => {
    mocks.deleteProject.mockResolvedValue({ error: 'Proiectul nu a fost găsit. Reîncarcă pagina.' })
    const user = userEvent.setup()
    render(<DeleteProjectButton id="p1" title="Cortul IMM" isPublished={false} />)

    await user.click(screen.getByRole('button', { name: 'Șterge proiectul Cortul IMM' }))
    await user.click(screen.getByRole('button', { name: 'Da, șterge' }))

    expect(mocks.deleteProject).toHaveBeenCalledWith('p1')
    expect(await screen.findByRole('alert')).toHaveTextContent('Proiectul nu a fost găsit. Reîncarcă pagina.')
    expect(mocks.refresh).not.toHaveBeenCalled()
  })
})
