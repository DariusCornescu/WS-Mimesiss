// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, useToast } from '../../src/components/ui/ToastProvider'

function Trigger({ message, type }: { message: string; type?: 'success' | 'error' | 'info' }) {
  const { showToast } = useToast()
  return <button type="button" onClick={() => showToast(message, type)}>{message}</button>
}

describe('ToastProvider', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('announces errors assertively and other messages politely inside a labelled region', () => {
    render(<ToastProvider><Trigger message="Salvat" type="success" /><Trigger message="Eroare" type="error" /></ToastProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Salvat' }))
    fireEvent.click(screen.getByRole('button', { name: 'Eroare' }))
    expect(screen.getByRole('region', { name: /Notificări/ })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Salvat')
    expect(screen.getByRole('alert')).toHaveTextContent('Eroare')
  })

  it('pauses the countdown while the pointer is over the notifications', () => {
    render(<ToastProvider><Trigger message="Salvat" type="success" /></ToastProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Salvat' }))
    const region = screen.getByRole('region', { name: /Notificări/ })
    fireEvent.pointerOver(region, { relatedTarget: document.body })
    act(() => { vi.advanceTimersByTime(20000) })
    expect(screen.getByRole('status')).toBeInTheDocument()
    fireEvent.pointerOut(region, { relatedTarget: document.body })
    act(() => { vi.advanceTimersByTime(5100) })
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows at most three toasts and hides older ones from assistive tech', () => {
    render(<ToastProvider><Trigger message="Mesaj" /></ToastProvider>)
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Mesaj' }))
    const all = document.querySelectorAll('[data-type]')
    expect(all).toHaveLength(4)
    expect(document.querySelectorAll('[data-limited]')).toHaveLength(1)
    expect(all[0]).toHaveAttribute('inert')
  })

  it('closes from its button', () => {
    render(<ToastProvider><Trigger message="Salvat" type="success" /></ToastProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'Salvat' }))
    fireEvent.click(screen.getByRole('button', { name: 'Închide notificarea' }))
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
