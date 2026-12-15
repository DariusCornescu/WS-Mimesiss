'use client'

import { useCallback, useState } from 'react'
import type { FormIssue } from '@/components/ui/ErrorSummary'

/**
 * Field and form-level errors for a hand-submitted form, in the shape
 * <ErrorSummary> and <Field> expect. `fail` bumps the key that moves focus to
 * the summary, so call it once per rejected submit.
 */
export function useFormErrors<Name extends string>(order: readonly Name[]) {
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Name, string>>>({})
  const [formError, setFormError] = useState('')
  const [focusKey, setFocusKey] = useState(0)

  /** Replaces the field errors; returns true when the form may be sent. */
  const check = useCallback((errors: Partial<Record<Name, string>>) => {
    setFieldErrors(errors)
    setFormError('')
    const valid = Object.values(errors).every(message => !message)
    if (!valid) setFocusKey(key => key + 1)
    return valid
  }, [])

  /** Shows an error that belongs to no single field, e.g. one from the server. */
  const fail = useCallback((message: string) => {
    setFormError(message)
    if (message) setFocusKey(key => key + 1)
  }, [])

  const clear = useCallback((name: Name) => {
    setFieldErrors(current => {
      if (!current[name]) return current
      const next = { ...current }
      delete next[name]
      return next
    })
  }, [])

  const reset = useCallback(() => {
    setFieldErrors({})
    setFormError('')
  }, [])

  const issues: FormIssue[] = formError
    ? [{ message: formError }]
    : order.filter(name => fieldErrors[name]).map(name => ({ fieldId: name, message: fieldErrors[name]! }))

  return { fieldErrors, formError, issues, focusKey, check, fail, clear, reset }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Loose check that catches typos before the sign-in provider is asked. */
export function emailError(value: string): string | undefined {
  if (!value.trim()) return 'Completează adresa de email.'
  if (!EMAIL.test(value.trim())) return 'Adresa de email trebuie să arate ca nume@exemplu.ro.'
  return undefined
}
