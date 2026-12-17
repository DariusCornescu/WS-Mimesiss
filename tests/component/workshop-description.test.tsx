// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import WorkshopDescription from '../../src/components/path/WorkshopDescription'

afterEach(cleanup)

describe('WorkshopDescription', () => {
  it('expands and collapses a long description in place', () => {
    const text = `${'Început de descriere. '.repeat(14)}\n\nFinalul ascuns.`
    render(<WorkshopDescription text={text} />)
    const button = screen.getByRole('button', { name: 'Citește mai mult' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText(/Finalul ascuns/)).not.toBeInTheDocument()
    fireEvent.click(button)
    expect(screen.getByRole('button', { name: 'Arată mai puțin' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/Finalul ascuns/)).toBeInTheDocument()
  })

  it('shows short text without a button', () => {
    render(<WorkshopDescription text="Un atelier scurt." />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
