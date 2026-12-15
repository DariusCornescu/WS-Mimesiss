'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@clerk/nextjs'
import AuthShell from './AuthShell'
import styles from './auth.module.css'
import Field from '@/components/ui/Field'
import ErrorSummary from '@/components/ui/ErrorSummary'
import { useFormErrors } from '@/hooks/useFormErrors'
import type { UserType } from '@/types/models'

const FIELDS = ['firstName', 'lastName', 'userType'] as const
const CATEGORIES: { value: UserType; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'elev', label: 'Elev' },
  { value: 'rezident', label: 'Rezident' },
]

export default function CompleteProfileForm(props: { firstName: string; lastName: string; userType: UserType | ''; returnTo?: string | null }) {
  const [firstName, setFirstName] = useState(props.firstName)
  const [lastName, setLastName] = useState(props.lastName)
  const [userType, setUserType] = useState(props.userType)
  const [busy, setBusy] = useState(false)
  const errors = useFormErrors(FIELDS)
  const router = useRouter()
  const { user } = useUser()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const valid = errors.check({
      firstName: firstName.trim() ? undefined : 'Completează prenumele.',
      lastName: lastName.trim() ? undefined : 'Completează numele.',
      userType: userType ? undefined : 'Alege categoria de participare.',
    })
    if (!valid) return
    setBusy(true)
    try {
      const response = await fetch('/api/auth/complete-profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ firstName, lastName, userType }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Nu am putut salva profilul.')
      await user?.reload()
      // Validated on the server by the page; only same-site paths reach here.
      router.replace(props.returnTo ?? '/dashboard')
      router.refresh()
    } catch (error) {
      errors.fail(error instanceof Error ? error.message : 'Nu am putut salva profilul. Încearcă din nou.')
      setBusy(false)
    }
  }

  return <AuthShell>
    <h1 className={styles.heading}>Completează-ți profilul</h1>
    <p className={styles.subtitle}>Numele apare pe bilet. Categoria decide ce bilete poți cumpăra.</p>
    <ErrorSummary issues={errors.issues} focusKey={errors.focusKey} className={styles.summary} />
    <form onSubmit={submit} className={styles.form} noValidate>
      <div className={styles.names}>
        <Field id="firstName" label="Prenume" error={errors.fieldErrors.firstName}>
          {control => <input {...control} className="field" name="firstName" autoComplete="given-name" value={firstName} onChange={e => { setFirstName(e.target.value); errors.clear('firstName') }} required maxLength={100} />}
        </Field>
        <Field id="lastName" label="Nume" error={errors.fieldErrors.lastName}>
          {control => <input {...control} className="field" name="lastName" autoComplete="family-name" value={lastName} onChange={e => { setLastName(e.target.value); errors.clear('lastName') }} required maxLength={100} />}
        </Field>
      </div>
      <Field id="userType" label="Profilul tău" error={errors.fieldErrors.userType}>
        {control => (
          <select {...control} name="userType" className="field" value={userType} onChange={e => { setUserType(e.target.value as UserType | ''); errors.clear('userType') }} required>
            <option value="" disabled>Alege categoria</option>
            {CATEGORIES.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}
          </select>
        )}
      </Field>
      <button type="submit" className="btn-primary w-full" disabled={busy} aria-busy={busy}>{busy ? 'Se salvează…' : 'Salvează și continuă'}</button>
    </form>
  </AuthShell>
}
