'use client'

import { useEffect, useRef, useState } from 'react'
import { useSignUp, useUser } from '@clerk/nextjs'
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
import { PASSWORD_MIN_LENGTH } from '@/lib/password-policy'
import { completeProfileUrl, readReturnTo, withReturnTo } from '@/lib/return-to'
import { useReturnTo } from '@/hooks/useReturnTo'

const ACCOUNT_FIELDS = ['firstName', 'lastName', 'email', 'password'] as const
const CODE_FIELDS = ['code'] as const

export default function SignupPage() {
  const { isLoaded, signUp, setActive } = useSignUp()
  const { user } = useUser()
  const router = useRouter()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState('')
  const [resendAfter, setResendAfter] = useState(0)
  const accountErrors = useFormErrors(ACCOUNT_FIELDS)
  const codeErrors = useFormErrors(CODE_FIELDS)
  const heading = useRef<HTMLHeadingElement>(null)
  const stepChanged = useRef(false)
  const returnTo = useReturnTo()

  useEffect(() => {
    if (user) router.replace(completeProfileUrl(readReturnTo()))
  }, [user, router])

  // Moving between steps replaces the whole form: put focus on the new
  // heading so keyboard and screen reader users start at the top of it.
  useEffect(() => {
    if (!stepChanged.current) return
    heading.current?.focus()
  }, [verifying])

  function goToStep(next: boolean) {
    stepChanged.current = true
    setVerifying(next)
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!isLoaded || !signUp || busy || googleBusy) return
    const valid = accountErrors.check({
      firstName: firstName.trim() ? undefined : 'Completează prenumele.',
      lastName: lastName.trim() ? undefined : 'Completează numele.',
      email: emailError(email),
      password: password.length >= PASSWORD_MIN_LENGTH ? undefined : `Parola trebuie să aibă cel puțin ${PASSWORD_MIN_LENGTH} caractere.`,
    })
    if (!valid) return
    setBusy(true)
    // Once the code step shows, a failure belongs to that step's summary.
    let onCodeStep = false
    try {
      const result = await signUp.create({ firstName: firstName.trim(), lastName: lastName.trim(), emailAddress: email.trim(), password })
      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId })
        router.replace(completeProfileUrl(readReturnTo()))
        return
      }
      codeErrors.reset()
      goToStep(true)
      onCodeStep = true
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
      setResendAfter(Date.now() + 30_000)
    } catch (error) {
      const message = authErrorMessage(error, 'Nu am putut crea contul. Încearcă din nou.')
      if (onCodeStep) codeErrors.fail(message)
      else accountErrors.fail(message)
    } finally { setBusy(false) }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault()
    if (!isLoaded || !signUp || busy) return
    if (!codeErrors.check({ code: /^\d{6}$/.test(code.trim()) ? undefined : 'Codul are 6 cifre. Îl găsești în emailul primit.' })) return
    setBusy(true)
    try {
      const result = await signUp.attemptEmailAddressVerification({ code: code.trim() })
      if (result.status === 'complete') {
        await setActive({ session: result.createdSessionId })
        router.replace(completeProfileUrl(readReturnTo()))
      } else {
        router.push(withReturnTo('/sign-up', readReturnTo()))
      }
    } catch (error) {
      codeErrors.fail(authErrorMessage(error, 'Nu am putut verifica adresa de email. Încearcă din nou.'))
    } finally { setBusy(false) }
  }

  async function resend() {
    if (!isLoaded || !signUp || busy) return
    if (Date.now() < resendAfter) {
      setNotice('Așteaptă 30 de secunde înainte de a solicita un cod nou.')
      return
    }
    setBusy(true)
    codeErrors.reset()
    setNotice('')
    try {
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
      setResendAfter(Date.now() + 30_000)
      setNotice('Am trimis un cod nou. Verifică și folderul Spam.')
    } catch (error) {
      codeErrors.fail(authErrorMessage(error, 'Nu am putut retrimite codul. Încearcă din nou.'))
    } finally { setBusy(false) }
  }

  return <AuthShell>
    {user ? <p role="status" className={styles.status}>Se deschide contul tău…</p> : verifying ? <>
      <h1 ref={heading} tabIndex={-1} className={styles.heading}>Verifică adresa de email</h1>
      <p className={styles.subtitle}>Am trimis un cod la <strong className="break-all">{email}</strong>. După verificare, îți vei confirma profilul.</p>
      <ErrorSummary issues={codeErrors.issues} focusKey={codeErrors.focusKey} className={styles.summary} />
      <form className={styles.form} onSubmit={verify} noValidate>
        <Field id="code" label="Cod de verificare" description="6 cifre, primite pe email." error={codeErrors.fieldErrors.code}>
          {control => <input {...control} name="code" className="field tracking-[0.3em]" value={code} onChange={e => { setCode(e.target.value); codeErrors.clear('code') }} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />}
        </Field>
        <button type="submit" className="btn-primary w-full" disabled={busy || !isLoaded} aria-busy={busy}>{busy ? 'Se verifică…' : 'Verifică și continuă'}</button>
      </form>
      <div className={styles.actions}>
        <button type="button" className={`${styles.link} ${styles.textButton}`} disabled={busy} onClick={resend}>Retrimite codul</button>
        <button type="button" className={`${styles.link} ${styles.textButton}`} disabled={busy} onClick={() => { goToStep(false); codeErrors.reset(); setCode(''); setNotice('') }}>Schimbă adresa de email</button>
      </div>
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
    </> : <>
      <h1 ref={heading} tabIndex={-1} className={styles.heading}>Creează-ți contul</h1>
      <p className={styles.subtitle}>Ai deja cont? <Link href={withReturnTo('/auth/login', returnTo)} className={styles.link}>Conectează-te</Link></p>
      <ErrorSummary issues={accountErrors.issues} focusKey={accountErrors.focusKey} className={styles.summary} />
      {process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true' && <>
        <GoogleButton mode="sign-up" returnTo={returnTo ?? null} disabled={busy} onError={accountErrors.fail} onBusyChange={setGoogleBusy} />
        <p className={styles.hint}>Îți vei confirma profilul la pasul următor.</p>
        <div className={styles.divider}>sau cu email</div>
      </>}
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.names}>
          <Field id="firstName" label="Prenume" error={accountErrors.fieldErrors.firstName}>
            {control => <input {...control} name="firstName" autoComplete="given-name" className="field" value={firstName} onChange={e => { setFirstName(e.target.value); accountErrors.clear('firstName') }} required maxLength={100} />}
          </Field>
          <Field id="lastName" label="Nume" error={accountErrors.fieldErrors.lastName}>
            {control => <input {...control} name="lastName" autoComplete="family-name" className="field" value={lastName} onChange={e => { setLastName(e.target.value); accountErrors.clear('lastName') }} required maxLength={100} />}
          </Field>
        </div>
        <Field id="email" label="Adresa de email" error={accountErrors.fieldErrors.email}>
          {control => <input {...control} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className="field" value={email} onChange={e => { setEmail(e.target.value); accountErrors.clear('email') }} required />}
        </Field>
        <Field id="password" label="Parolă" description={`Cel puțin ${PASSWORD_MIN_LENGTH} caractere.`} error={accountErrors.fieldErrors.password}>
          {control => <PasswordInput {...control} name="password" autoComplete="new-password" value={password} onChange={e => { setPassword(e.target.value); accountErrors.clear('password') }} required minLength={PASSWORD_MIN_LENGTH} />}
        </Field>
        <div id="clerk-captcha" />
        <button type="submit" className="btn-primary w-full" disabled={!isLoaded || busy || googleBusy} aria-busy={busy}>{busy ? 'Se creează contul…' : 'Creează contul'}</button>
      </form>
    </>}
  </AuthShell>
}
