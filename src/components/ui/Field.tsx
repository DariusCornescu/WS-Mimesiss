import type { ReactNode } from 'react'

/** Attributes a control needs to be wired to its label, description and error. */
export interface FieldControlProps {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

interface FieldProps {
  /** Id of the control; the description and error ids derive from it. */
  id: string
  label: ReactNode
  /** Shown under the label, linked to the control through aria-describedby. */
  description?: ReactNode
  /** Validation message; marks the field invalid and is read with the control. */
  error?: string
  /** Adds a visual marker; the control still needs its own `required`. */
  required?: boolean
  /** Visually hidden label, for controls whose purpose is clear from context. */
  hideLabel?: boolean
  className?: string
  children: (control: FieldControlProps) => ReactNode
}

export const fieldDescriptionId = (id: string) => `${id}-description`
export const fieldErrorId = (id: string) => `${id}-error`

/**
 * Label, control, description and error as one unit. State is exposed as
 * `data-invalid` on the root so styles can follow it, and the control gets the
 * ids it must reference through a render prop, so any input, select or
 * textarea can be used without wrapping it.
 */
export default function Field({ id, label, description, error, required, hideLabel, className, children }: FieldProps) {
  const describedBy = [description ? fieldDescriptionId(id) : null, error ? fieldErrorId(id) : null].filter(Boolean).join(' ')

  return (
    <div className={`group/field min-w-0 ${className ?? ''}`} data-invalid={error ? '' : undefined}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-medium text-foreground'}>
        {label}
        {required && <span className="ml-0.5 text-muted-foreground" aria-hidden="true">*</span>}
      </label>
      {description && (
        <p id={fieldDescriptionId(id)} className="-mt-0.5 mb-2 text-sm leading-5 text-muted-foreground">
          {description}
        </p>
      )}
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {error && (
        <p id={fieldErrorId(id)} className="mt-1.5 text-sm font-medium leading-5 text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
