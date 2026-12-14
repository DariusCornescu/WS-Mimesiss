'use client'

import { useEffect, useRef } from 'react'

export interface FormIssue {
  /** Id of the control to jump to; omitted for errors that belong to no field. */
  fieldId?: string
  message: string
}

interface ErrorSummaryProps {
  issues: FormIssue[]
  /**
   * Changes on every failed submit. The summary takes focus each time it
   * changes, so a screen reader announces it and the keyboard starts there.
   */
  focusKey: number
  title?: string
  className?: string
}

/**
 * Lists what stopped a form from being sent, above the form. Each field issue
 * links to its control; activating the link focuses the control rather than
 * only scrolling to it.
 */
export default function ErrorSummary({ issues, focusKey, title, className }: ErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (focusKey > 0 && issues.length > 0) ref.current?.focus()
    // Only a new submit should move focus, not edits that shrink the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey])

  if (issues.length === 0) return null

  const heading = title ?? (issues.length === 1 && !issues[0].fieldId ? null : 'Verifică datele de mai jos')

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className={`rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm leading-6 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring ${className ?? ''}`}
    >
      {heading && <p className="font-semibold">{heading}</p>}
      {issues.length === 1 && !issues[0].fieldId ? (
        <p>{issues[0].message}</p>
      ) : (
        <ul className={heading ? 'mt-1 space-y-1' : 'space-y-1'}>
          {issues.map(issue => (
            <li key={`${issue.fieldId ?? 'form'}-${issue.message}`}>
              {issue.fieldId ? (
                <a
                  href={`#${issue.fieldId}`}
                  onClick={event => {
                    const control = document.getElementById(issue.fieldId!)
                    if (!control) return
                    event.preventDefault()
                    control.focus()
                    control.scrollIntoView?.({ block: 'center', behavior: 'auto' })
                  }}
                  className="font-medium text-destructive underline underline-offset-2"
                >
                  {issue.message}
                </a>
              ) : issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
