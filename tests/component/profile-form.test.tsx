// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../../src/types/models'

const reload = vi.fn()
let clerkUser: Record<string, unknown>

vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ isLoaded: true, user: clerkUser }) }))
const updateProfile = vi.hoisted(() => vi.fn())
vi.mock('../../src/app/dashboard/profile/actions', () => ({ updateProfile }))

import ProfileForm from '../../src/components/ProfileForm'

const stored: User = {
  _id: 'u1', clerkId: 'user_1', email: 'old@example.test', firstName: 'Ana', lastName: 'Pop',
  role: 'user', createdAt: new Date(), updatedAt: new Date(), userType: 'student',
  phone: '0700000000', institution: 'UMF', city: 'București',
}

beforeEach(() => {
  reload.mockReset()
  updateProfile.mockReset()
  updateProfile.mockResolvedValue({ success: true, message: 'Profilul a fost actualizat cu succes!' })
  clerkUser = {
    reload,
    emailAddresses: [{ emailAddress: 'old@example.test' }, { emailAddress: 'primary@example.test' }],
    primaryEmailAddress: { emailAddress: 'primary@example.test' },
  }
})

describe('ProfileForm', () => {
  it('shows the primary email address', () => {
    render(<ProfileForm mongoUser={stored} />)
    expect(screen.getByLabelText('Adresa de email')).toHaveValue('primary@example.test')
  })

  it('keeps the saved values when the user object is replaced after saving', async () => {
    const onSaved = vi.fn()
    const { rerender } = render(<ProfileForm mongoUser={stored} onSaved={onSaved} />)
    const phone = screen.getByLabelText(/Telefon/)
    fireEvent.change(phone, { target: { value: '0711111111' } })
    fireEvent.click(screen.getByRole('button', { name: /Salvează modificările/ }))

    expect(await screen.findByText('Profilul a fost actualizat cu succes!')).toBeInTheDocument()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))

    // Clerk hands back a new user object and the page still holds the old record.
    clerkUser = { ...clerkUser }
    rerender(<ProfileForm mongoUser={{ ...stored }} onSaved={onSaved} />)
    expect(screen.getByLabelText(/Telefon/)).toHaveValue('0711111111')
  })

  it('stops an invalid phone on the page, links the error and focuses the summary', async () => {
    render(<ProfileForm mongoUser={stored} />)
    const phone = screen.getByLabelText(/Telefon/)
    fireEvent.change(phone, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: /Salvează modificările/ }))

    const summary = await screen.findByRole('alert')
    expect(summary).toHaveFocus()
    expect(updateProfile).not.toHaveBeenCalled()
    expect(phone).toHaveAttribute('aria-invalid', 'true')
    expect(phone).toHaveAccessibleDescription(expect.stringContaining('între 9 și 15 cifre'))

    fireEvent.change(phone, { target: { value: '0722 123 456' } })
    expect(phone).not.toHaveAttribute('aria-invalid')
  })

  it('shows a refusal from the server in the summary', async () => {
    updateProfile.mockResolvedValueOnce({ success: false, message: 'Prea multe încercări.' })
    render(<ProfileForm mongoUser={stored} />)
    fireEvent.click(screen.getByRole('button', { name: /Salvează modificările/ }))

    const summary = await screen.findByRole('alert')
    expect(summary).toHaveTextContent('Prea multe încercări.')
    await waitFor(() => expect(summary).toHaveFocus())
  })
})
