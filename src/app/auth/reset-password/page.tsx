'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSignIn, useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import AuthShell from '@/components/auth/AuthShell'
import PasswordInput from '@/components/auth/PasswordInput'
import styles from '@/components/auth/auth.module.css'
import Field from '@/components/ui/Field'
import ErrorSummary from '@/components/ui/ErrorSummary'
import { useFormErrors } from '@/hooks/useFormErrors'
import { PASSWORD_MIN_LENGTH } from '@/lib/password-policy'

const FIELDS = ['code', 'password', 'confirmPassword'] as const

function ResetPasswordForm() {
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const errors = useFormErrors(FIELDS)

  const { signIn, isLoaded, setActive } = useSignIn()
  const { user } = useUser()
  const router = useRouter()
  const searchParams = useSearchParams()

  // Redirect if user is already logged in
  useEffect(() => {
    if (user) {
      router.push('/dashboard')
    }
  }, [user, router])

  // Set by the forgot-password step so the code can be resent from here.
  const email = searchParams.get('email') ?? ''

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

    const valid = errors.check({
      code: code.trim() ? undefined : 'Completează codul primit pe email.',
      password: password.length >= PASSWORD_MIN_LENGTH ? undefined : `Parola trebuie să aibă cel puțin ${PASSWORD_MIN_LENGTH} caractere.`,
      confirmPassword: !confirmPassword
        ? 'Reintrodu parola nouă.'
        : confirmPassword !== password ? 'Parolele nu se potrivesc.' : undefined,
    })
    if (!valid) return

    setIsLoading(true)
    setNotice('')

    try {
      // Attempt to reset the password using the code
      const result = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code: code.trim(),
        password,
      })

      if (result.status === 'complete') {
        // Set the active session to ensure proper authentication state
        if (result.createdSessionId && setActive) {
          await setActive({ session: result.createdSessionId })
        }

        router.replace('/dashboard')
        router.refresh()
      } else {
        errors.fail('Procesul de resetare nu s-a finalizat. Încearcă din nou.')
      }
    } catch (err: unknown) {
      console.error('Password reset error:', err)
      if (err && typeof err === 'object' && 'errors' in err && Array.isArray(err.errors) && err.errors[0]) {
        const errorMsg = err.errors[0].message
        const errorCode = err.errors[0].code

        switch (errorCode) {
          case 'form_code_incorrect':
          case 'verification_failed':
            errors.fail('Codul de verificare este incorect sau a expirat.')
            break
          case 'form_password_validation_failed':
            errors.fail(`Parola nu îndeplinește cerințele de securitate (minim ${PASSWORD_MIN_LENGTH} caractere).`)
            break
          case 'form_password_too_common':
            errors.fail('Parola este prea comună. Alege o parolă mai sigură.')
            break
          case 'session_exists':
            router.replace('/dashboard')
            router.refresh()
            return
          default:
            errors.fail(errorMsg || 'A apărut o eroare. Încearcă din nou.')
        }
      } else {
        errors.fail('A apărut o eroare. Încearcă din nou.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  const resendCode = async () => {
    if (!email || !isLoaded) return

    try {
      setNotice('')
      await signIn.create({
        strategy: 'reset_password_email_code',
        identifier: email,
      })
      errors.reset()
      setNotice('Codul a fost retrimis. Verifică și folderul Spam.')
    } catch (err: unknown) {
      console.error('Resend code error:', err)
      setNotice('')
      errors.fail('Nu s-a putut retrimite codul.')
    }
  }

  return (
    <AuthShell>
      <h1 className={styles.heading}>Alege o parolă nouă</h1>
      <p className={styles.subtitle}>
        Introdu codul primit pe email.
        {email && <> L-am trimis la <strong className="break-all">{email}</strong>.</>}
      </p>

      <ErrorSummary issues={errors.issues} focusKey={errors.focusKey} className={styles.summary} />
      {notice && <p role="status" className={styles.success}>{notice}</p>}

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <div>
          <Field id="code" label="Cod de verificare" error={errors.fieldErrors.code}>
            {control => (
              <input
                {...control}
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => { setCode(e.target.value); errors.clear('code') }}
                className="field tracking-[0.3em]"
              />
            )}
          </Field>
          {email && <button type="button" onClick={resendCode} className={`${styles.link} ${styles.textButton} text-sm`} disabled={!isLoaded}>Retrimite codul</button>}
        </div>

        <Field id="password" label="Parola nouă" description={`Cel puțin ${PASSWORD_MIN_LENGTH} caractere.`} error={errors.fieldErrors.password}>
          {control => (
            <PasswordInput
              {...control}
              name="password"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              value={password}
              onChange={(e) => { setPassword(e.target.value); errors.clear('password') }}
            />
          )}
        </Field>

        <Field id="confirmPassword" label="Confirmă parola" error={errors.fieldErrors.confirmPassword}>
          {control => (
            <PasswordInput
              {...control}
              name="confirmPassword"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); errors.clear('confirmPassword') }}
            />
          )}
        </Field>

        <button
          type="submit"
          disabled={!isLoaded || isLoading}
          className="btn-primary w-full"
          aria-busy={isLoading}
        >
          {isLoading ? 'Se salvează…' : 'Salvează parola nouă'}
        </button>
      </form>

      <div className={styles.actions}>
        <Link href="/auth/forgot-password" className={`${styles.link} ${styles.textButton}`}>Cere un cod nou</Link>
        <Link href="/auth/login" className={`${styles.link} ${styles.textButton}`}>Înapoi la conectare</Link>
      </div>
    </AuthShell>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthShell><p role="status" className={styles.status}>Se încarcă…</p></AuthShell>}>
      <ResetPasswordForm />
    </Suspense>
  )
}
