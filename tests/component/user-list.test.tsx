// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../../src/types/models'

const mocks = vi.hoisted(() => ({
  updateUserRole: vi.fn(),
  deleteUser: vi.fn(),
  getUserDeletionImpact: vi.fn(),
  push: vi.fn(),
}))

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/app/admin/users/actions', () => ({
  updateUserRole: mocks.updateUserRole,
  deleteUser: mocks.deleteUser,
  getUserDeletionImpact: mocks.getUserDeletionImpact,
}))
vi.mock('@/components/SimpleUserQRCode', () => ({ default: () => <p>QR</p> }))

import UserList from '../../src/components/admin/UserList'

const ana: User = {
  _id: 'u1', clerkId: 'user_ana', email: 'ana@example.test', firstName: 'Ana', lastName: 'Pop',
  role: 'user', userType: 'student', createdAt: new Date('2026-01-02'), updatedAt: new Date('2026-01-02'),
}
const admin: User = { ...ana, _id: 'u2', clerkId: 'user_admin', email: 'admin@example.test', firstName: 'Ion', lastName: 'Admin', role: 'admin' }

beforeEach(() => {
  Object.values(mocks).forEach(mock => mock.mockReset())
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
  mocks.getUserDeletionImpact.mockResolvedValue({ success: true, activeTickets: 2, registrations: 1 })
})

/** The phone card trigger opens the sheet; the desktop one opens a menu. Both render in jsdom. */
const cardTrigger = (name: string) => screen.getAllByRole('button', { name: `Acțiuni pentru ${name}` }).find(button => button.getAttribute('aria-haspopup') === 'dialog')!

describe('UserList on phones', () => {
  it('opens the actions sheet from a card and edits the role there', async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn(async () => {})
    mocks.updateUserRole.mockResolvedValueOnce({ success: true, message: 'Utilizator actualizat.' })
    render(<UserList users={[ana, admin]} currentUserId="user_admin" onRefresh={onRefresh} />)

    await user.click(cardTrigger('Ana Pop'))
    const sheet = screen.getByRole('dialog', { name: 'Ana Pop' })
    await user.click(within(sheet).getByRole('button', { name: 'Editează rolul și categoria' }))

    expect(screen.getByRole('dialog', { name: 'Editează utilizatorul' })).toBeInTheDocument()
    const role = screen.getByLabelText('Rol')
    expect(role).toHaveFocus()
    await user.selectOptions(role, 'moderator')
    await user.click(screen.getByRole('button', { name: 'Salvează' }))

    await waitFor(() => expect(mocks.updateUserRole).toHaveBeenCalledTimes(1))
    const sent = mocks.updateUserRole.mock.calls[0][0] as FormData
    expect(Object.fromEntries(sent)).toEqual({ userId: 'user_ana', role: 'moderator', userType: 'student' })
    expect(await screen.findByText('Utilizator actualizat.')).toBeInTheDocument()
    expect(onRefresh).toHaveBeenCalled()
  })

  it('does not offer editing or deleting your own account', async () => {
    const user = userEvent.setup()
    render(<UserList users={[admin]} currentUserId="user_admin" />)

    await user.click(cardTrigger('Ion Admin'))
    expect(screen.getByRole('button', { name: 'Editează rolul și categoria' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Șterge utilizatorul' })).toBeDisabled()
  })

  it('states the impact before deleting and starts on Cancel', async () => {
    const user = userEvent.setup()
    render(<UserList users={[ana]} currentUserId="user_admin" />)

    await user.click(cardTrigger('Ana Pop'))
    await user.click(screen.getByRole('button', { name: 'Șterge utilizatorul' }))

    expect(await screen.findByText(/Se vor anula 2 bilete active/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anulează' })).toHaveFocus()
    expect(mocks.deleteUser).not.toHaveBeenCalled()
  })
})
