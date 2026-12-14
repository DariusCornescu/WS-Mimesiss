// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  signInCreate: vi.fn(),
  signUpCreate: vi.fn(),
  prepare: vi.fn(),
  attempt: vi.fn(),
  setActive: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: null }),
  useSignIn: () => ({ isLoaded: true, signIn: { create: mocks.signInCreate }, setActive: mocks.setActive }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { create: mocks.signUpCreate, prepareEmailAddressVerification: mocks.prepare, attemptEmailAddressVerification: mocks.attempt },
    setActive: mocks.setActive,
  }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace, push: mocks.push, refresh: vi.fn() }) }))

import LoginPage from '../../src/app/auth/login/page'
import SignupPage from '../../src/app/auth/signup/page'

beforeEach(() => {
  Object.values(mocks).forEach(mock => mock.mockReset())
})

describe('LoginPage', () => {
  it('flags empty fields inline and focuses the summary without calling the provider', async () => {
    const user = userEvent.setup()
    render(<LoginPage />)

    await user.click(screen.getByRole('button', { name: 'Conectează-te' }))

    expect(screen.getByRole('alert')).toHaveFocus()
    expect(mocks.signInCreate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Adresa de email')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Parolă')).toHaveAccessibleDescription('Completează parola.')
    expect(screen.getByLabelText('Adresa de email')).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText('Parolă')).toHaveAttribute('autocomplete', 'current-password')
  })

  it('reports a provider refusal at the top of the form', async () => {
    const user = userEvent.setup()
    mocks.signInCreate.mockRejectedValueOnce({ errors: [{ code: 'too_many_requests' }] })
    render(<LoginPage />)

    await user.type(screen.getByLabelText('Adresa de email'), 'ana@example.test')
    await user.type(screen.getByLabelText('Parolă'), 'parola-lunga')
    await user.click(screen.getByRole('button', { name: 'Conectează-te' }))

    const summary = await screen.findByRole('alert')
    expect(summary).toHaveTextContent('Prea multe încercări')
    await waitFor(() => expect(summary).toHaveFocus())
  })
})

describe('SignupPage', () => {
  it('moves focus to the code step heading once the account is created', async () => {
    const user = userEvent.setup()
    mocks.signUpCreate.mockResolvedValueOnce({ status: 'missing_requirements' })
    mocks.prepare.mockResolvedValueOnce({})
    render(<SignupPage />)

    await user.type(screen.getByLabelText('Prenume'), 'Ana')
    await user.type(screen.getByLabelText('Nume'), 'Pop')
    await user.type(screen.getByLabelText('Adresa de email'), 'ana@example.test')
    await user.type(screen.getByLabelText('Parolă'), 'o-parola-destul-de-lunga')
    await user.click(screen.getByRole('button', { name: 'Creează contul' }))

    const heading = await screen.findByRole('heading', { name: 'Verifică adresa de email' })
    expect(heading).toHaveFocus()
    expect(screen.getByLabelText('Cod de verificare')).toHaveAttribute('autocomplete', 'one-time-code')
  })

  it('rejects a short code before asking the provider', async () => {
    const user = userEvent.setup()
    mocks.signUpCreate.mockResolvedValueOnce({ status: 'missing_requirements' })
    mocks.prepare.mockResolvedValueOnce({})
    render(<SignupPage />)

    await user.type(screen.getByLabelText('Prenume'), 'Ana')
    await user.type(screen.getByLabelText('Nume'), 'Pop')
    await user.type(screen.getByLabelText('Adresa de email'), 'ana@example.test')
    await user.type(screen.getByLabelText('Parolă'), 'o-parola-destul-de-lunga')
    await user.click(screen.getByRole('button', { name: 'Creează contul' }))
    await user.type(await screen.findByLabelText('Cod de verificare'), '123')
    await user.click(screen.getByRole('button', { name: 'Verifică și continuă' }))

    expect(mocks.attempt).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Cod de verificare')).toHaveAttribute('aria-invalid', 'true')
  })
})
