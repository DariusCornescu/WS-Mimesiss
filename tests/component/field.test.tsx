// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import Field from '../../src/components/ui/Field'
import ErrorSummary from '../../src/components/ui/ErrorSummary'

describe('Field', () => {
  it('links the label, description and error to the control', () => {
    render(
      <Field id="phone" label="Telefon" description="Doar pentru anunțuri urgente." error="Introdu un număr valid.">
        {control => <input {...control} />}
      </Field>,
    )
    const input = screen.getByLabelText('Telefon')
    expect(input).toHaveAccessibleDescription('Doar pentru anunțuri urgente. Introdu un număr valid.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })

  it('leaves a valid control unmarked', () => {
    render(<Field id="city" label="Oraș">{control => <input {...control} />}</Field>)
    const input = screen.getByLabelText('Oraș')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')
  })
})

describe('ErrorSummary', () => {
  it('takes focus on each failed submit and jumps to the field', async () => {
    const user = userEvent.setup()
    const issues = [{ fieldId: 'email', message: 'Introdu adresa de email.' }]
    const { rerender } = render(<><ErrorSummary issues={issues} focusKey={0} /><input id="email" aria-label="Email" /></>)
    expect(screen.getByRole('alert')).not.toHaveFocus()

    rerender(<><ErrorSummary issues={issues} focusKey={1} /><input id="email" aria-label="Email" /></>)
    expect(screen.getByRole('alert')).toHaveFocus()

    await user.click(screen.getByRole('link', { name: 'Introdu adresa de email.' }))
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it('renders nothing without issues', () => {
    const { container } = render(<ErrorSummary issues={[]} focusKey={3} />)
    expect(container).toBeEmptyDOMElement()
  })
})
