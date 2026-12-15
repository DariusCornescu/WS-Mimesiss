'use client'

import { useState, useEffect } from 'react'
import { useSignIn, useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import AuthShell from '@/components/auth/AuthShell'
import GoogleButton from '@/components/auth/GoogleButton'
import PasswordInput from '@/components/auth/PasswordInput'
import styles from '@/components/auth/auth.module.css'
import Field from '@/components/ui/Field'
import ErrorSummary from '@/components/ui/ErrorSummary'
import { emailError, useFormErrors } from '@/hooks/useFormErrors'
import { authErrorMessage } from '@/lib/auth-errors'
import { completeProfileUrl, readReturnTo, withReturnTo } from '@/lib/return-to'
import { useReturnTo } from '@/hooks/useReturnTo'

const FIELDS = ['email', 'password'] as const

export default function LoginPage() {
  const { isLoaded, signIn, setActive } = useSignIn()
  const { user } = useUser()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const errors = useFormErrors(FIELDS)
  const returnTo = useReturnTo()

  // Handlers and effects read the URL directly: the rendered value is still
  // undefined during hydration, and the return path must not be dropped.
  useEffect(() => { if (user) router.replace(completeProfileUrl(readReturnTo())) }, [user, router])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!isLoaded || !signIn || busy || googleBusy) return
    const valid = errors.check({ email: emailError(email), password: password ? undefined : 'Completează parola.' })
    if (!valid) return
    setBusy(true)
    try {
      const result = await signIn.create({ identifier: email.trim(), password })
      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId })
        router.replace(completeProfileUrl(readReturnTo()))
      } else {
        router.push(withReturnTo('/sign-in', readReturnTo()))
      }
    } catch (error) {
      errors.fail(authErrorMessage(error, 'Nu am putut finaliza conectarea. Verifică emailul și parola sau încearcă din nou.'))
    } finally { setBusy(false) }
  }

  return <AuthShell>
    {user ? <p role="status" className={styles.status}>Se deschide contul tău…</p> : <>
      <h1 className={styles.heading}>Bine ai revenit</h1>
      <p className={styles.subtitle}>Nu ai încă un cont? <Link href={withReturnTo('/auth/signup', returnTo)} className={styles.link}>Creează-ți contul</Link></p>
      {returnTo?.startsWith('/qr/') && <p role="status" className={styles.notice}>Conectează-te ca organizator pentru a confirma prezența.</p>}
      <ErrorSummary issues={errors.issues} focusKey={errors.focusKey} className={styles.summary} />
      {process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true' && <>
        <GoogleButton mode="sign-in" returnTo={returnTo ?? null} disabled={busy} onError={errors.fail} onBusyChange={setGoogleBusy} />
        <div className={styles.divider}>sau cu email</div>
      </>}
      <form className={styles.form} onSubmit={submit} noValidate>
        <Field id="email" label="Adresa de email" error={errors.fieldErrors.email}>
          {control => <input {...control} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className="field" value={email} onChange={e => { setEmail(e.target.value); errors.clear('email') }} required />}
        </Field>
        <div>
          <Field id="password" label="Parolă" error={errors.fieldErrors.password}>
            {control => <PasswordInput {...control} name="password" autoComplete="current-password" value={password} onChange={e => { setPassword(e.target.value); errors.clear('password') }} required />}
          </Field>
          <Link href="/auth/forgot-password" className={`${styles.link} ${styles.textButton} text-sm`}>Ai uitat parola?</Link>
        </div>
        <button type="submit" className="btn-primary w-full" disabled={!isLoaded || busy || googleBusy} aria-busy={busy}>{busy ? 'Se conectează…' : 'Conectează-te'}</button>
      </form>
    </>}
  </AuthShell>
}
