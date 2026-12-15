// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const registerForWorkshop = vi.fn()
const refresh = vi.fn()
const showToast = vi.fn()

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('../../src/app/congres/workshops/actions', () => ({ registerForWorkshop: (data: FormData) => registerForWorkshop(data) }))
vi.mock('../../src/components/ui/ToastProvider', () => ({ useToast: () => ({ showToast }) }))

const { default: CancelRegistrationButton } = await import('../../src/components/CancelRegistrationButton')

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
  registerForWorkshop.mockReset()
  refresh.mockReset()
  showToast.mockReset()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('CancelRegistrationButton', () => {
  it('does nothing until the cancellation is confirmed', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm')
    render(<CancelRegistrationButton workshopId="w1" title="Sutură" />)
    await user.click(screen.getByRole('button', { name: 'Anulează înscrierea' }))
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Anulezi înscrierea?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Păstrează locul' }))
    expect(registerForWorkshop).not.toHaveBeenCalled()
  })

  it('cancels from the confirm step and refreshes the account', async () => {
    const user = userEvent.setup()
    registerForWorkshop.mockResolvedValue({ success: true })
    render(<CancelRegistrationButton workshopId="w1" title="Sutură" />)
    await user.click(screen.getByRole('button', { name: 'Anulează înscrierea' }))
    await user.click(screen.getByRole('button', { name: 'Da, anulează' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    const data = registerForWorkshop.mock.calls[0][0] as FormData
    expect(data.get('workshopId')).toBe('w1')
    expect(data.get('action')).toBe('cancel')
    expect(showToast).toHaveBeenCalledWith('Înscrierea a fost anulată.', 'info')
  })

  it('keeps the step open and reports a refusal', async () => {
    const user = userEvent.setup()
    registerForWorkshop.mockResolvedValue({ success: false, error: 'Termenul limită a trecut.' })
    render(<CancelRegistrationButton workshopId="w1" title="Sutură" />)
    await user.click(screen.getByRole('button', { name: 'Anulează înscrierea' }))
    await user.click(screen.getByRole('button', { name: 'Da, anulează' }))
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Termenul limită a trecut.', 'error'))
    expect(screen.getByRole('dialog', { name: 'Anulezi înscrierea?' })).toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })
})
