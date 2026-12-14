// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AttendanceToggle from '../../src/components/AttendanceToggle'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

afterEach(() => vi.restoreAllMocks())

describe('AttendanceToggle', () => {
  it('confirms attendance for this participant and registration', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ success: true, message: 'Prezența a fost confirmată' }))
    render(<AttendanceToggle registrationId="reg_1" userId="user_1" initialStatus={false} />)

    expect(screen.getByText('Prezență neconfirmată')).toBeInTheDocument()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirmă prezența' })) })

    expect(fetchMock).toHaveBeenCalledWith('/api/admin/attendance/user_1', expect.objectContaining({ method: 'PATCH' }))
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ registrationId: 'reg_1', confirmed: true })
    expect(screen.getByRole('status')).toHaveTextContent('Prezența a fost confirmată')
    expect(screen.getByText('Prezență confirmată')).toBeInTheDocument()
    expect(screen.getByText(/Confirmată azi la/)).toBeInTheDocument()
  })

  it('gives moderators no undo once attendance is confirmed', () => {
    render(<AttendanceToggle registrationId="reg_1" userId="user_1" initialStatus confirmedAt="2020-12-12T08:05:00.000Z" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Doar un administrator poate anula prezența.')).toBeInTheDocument()
    expect(screen.getByText('Confirmată 12 dec. la 10:05')).toBeInTheDocument()
  })

  it('shows a refused update inline as an alert', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: 'Doar administratorul poate anula prezența.' }, 403))
    render(<AttendanceToggle registrationId="reg_1" userId="user_1" initialStatus canRevoke />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Anulează prezența' })) })
    expect(screen.getByRole('alert')).toHaveTextContent('Doar administratorul poate anula prezența.')
    expect(screen.getByText('Prezență confirmată')).toBeInTheDocument()
  })
})
