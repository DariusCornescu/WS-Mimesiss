'use client'

import { useState, useEffect } from 'react'
import { useSignIn, useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AuthShell from '@/components/auth/AuthShell'
import styles from '@/components/auth/auth.module.css'
import Field from '@/components/ui/Field'
import ErrorSummary from '@/components/ui/ErrorSummary'
import { emailError, useFormErrors } from '@/hooks/useFormErrors'

const FIELDS = ['email'] as const

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const errors = useFormErrors(FIELDS)
  const { signIn, isLoaded } = useSignIn()
  const { user } = useUser()
  const router = useRouter()

  // Redirect if user is already logged in
  useEffect(() => {
    if (user) {
      router.push('/dashboard')
    }
  }, [user, router])

  // Don't render the form if user is already logged in
  if (user) {
    return (
      <AuthShell>
        <p role="status" className={styles.status}>Ești deja conectat. Se deschide contul tău…</p>
      </AuthShell>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!isLoaded) return
    if (!errors.check({ email: emailError(email) })) return

    setIsLoading(true)
    setSuccessMessage('')

    try {
      // Create a password reset using Clerk
      const result = await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: email.trim(),
      })

      if (result.status === 'needs_first_factor') {
        setSuccessMessage('Am trimis codul de resetare. Verifică și folderul Spam.')

        // Redirect to reset password page after 2 seconds
        setTimeout(() => {
          router.push(`/auth/reset-password?email=${encodeURIComponent(email.trim())}`)
        }, 2000)
      } else {
        errors.fail('Nu am putut începe resetarea. Încearcă din nou.')
      }
    } catch (err: unknown) {
      console.error('Password reset error:', err)
      if (err && typeof err === 'object' && 'errors' in err && Array.isArray(err.errors) && err.errors[0]) {
        const errorCode = err.errors[0].code
        const errorMessage = err.errors[0].message

        switch (errorCode) {
          case 'form_identifier_not_found':
            errors.fail('Nu există niciun cont cu această adresă de email.')
            break
          case 'form_identifier_invalid':
            errors.fail('Adresa de email nu este validă.')
            break
          case 'too_many_requests':
            errors.fail('Prea multe încercări. Așteaptă câteva minute și încearcă din nou.')
            break
          default:
            errors.fail(errorMessage || 'A apărut o eroare. Încearcă din nou.')
        }
      } else {
        errors.fail('A apărut o eroare. Încearcă din nou.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthShell>
      <h1 className={styles.heading}>Resetează parola</h1>
      <p className={styles.subtitle}>Îți trimitem pe email un cod cu care alegi o parolă nouă.</p>

      {successMessage && <p role="status" className={styles.success}>{successMessage}</p>}
      <ErrorSummary issues={errors.issues} focusKey={errors.focusKey} className={styles.summary} />

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <Field id="email" label="Adresa de email" error={errors.fieldErrors.email}>
          {control => (
            <input
              {...control}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => { setEmail(e.target.value); errors.clear('email') }}
              className="field"
            />
          )}
        </Field>

        <button
          type="submit"
          disabled={!isLoaded || isLoading || Boolean(successMessage)}
          className="btn-primary w-full"
          aria-busy={isLoading}
        >
          {isLoading ? 'Se trimite…' : 'Trimite codul'}
        </button>
      </form>

      <div className={styles.actions}>
        <Link href="/auth/login" className={`${styles.link} ${styles.textButton}`}>Înapoi la conectare</Link>
      </div>
    </AuthShell>
  )
}
