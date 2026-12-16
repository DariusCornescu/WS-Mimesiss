'use client'

import { useState, type FormEvent } from 'react'
import { PiPaperPlaneTiltLight } from 'react-icons/pi'
import Field from '@/components/ui/Field'
import { messageInterests } from '@/lib/contact-messages'
import styles from './JoinForm.module.css'

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string }

/** The "Alătură-te" form on /despre; messages land in /admin/mesaje. */
export default function JoinForm() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>
    setStatus({ kind: 'sending' })
    setErrors({})
    try {
      const response = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      const body = await response.json().catch(() => ({})) as { error?: string; fields?: Record<string, string> }
      if (!response.ok) {
        setErrors(body.fields ?? {})
        setStatus({ kind: 'error', message: body.error || 'Mesajul nu a putut fi trimis. Încearcă din nou.' })
        return
      }
      form.reset()
      setStatus({ kind: 'sent' })
    } catch {
      setStatus({ kind: 'error', message: 'Nu ne-am putut conecta. Verifică internetul și încearcă din nou.' })
    }
  }

  if (status.kind === 'sent') {
    return <div className={styles.sent} role="status">
      <span className={styles.sentIcon} aria-hidden="true"><PiPaperPlaneTiltLight /></span>
      <h3>Mulțumim! Mesajul a ajuns la noi.</h3>
      <p>Îți răspundem pe e-mail în câteva zile.</p>
      <button type="button" className={styles.again} onClick={() => setStatus({ kind: 'idle' })}>Trimite alt mesaj</button>
    </div>
  }

  return <form className={styles.form} onSubmit={submit} noValidate>
    <div className={styles.row}>
      <Field id="join-name" label="Nume" required error={errors.name}>
        {control => <input {...control} name="name" autoComplete="name" required maxLength={120} className={styles.input} />}
      </Field>
      <Field id="join-email" label="E-mail" required error={errors.email}>
        {control => <input {...control} name="email" type="email" autoComplete="email" required maxLength={200} className={styles.input} />}
      </Field>
    </div>
    <fieldset className={styles.interests} aria-describedby={errors.interest ? 'join-interest-error' : undefined}>
      <legend>Ce te interesează?</legend>
      <div>
        {messageInterests.map((item, index) => <label key={item.value} className={styles.chip}>
          <input type="radio" name="interest" value={item.value} defaultChecked={index === 0} />
          <span>{item.label}</span>
        </label>)}
      </div>
      {errors.interest && <p id="join-interest-error" className={styles.error}>{errors.interest}</p>}
    </fieldset>
    <Field id="join-message" label="Mesaj" required error={errors.message}>
      {control => <textarea {...control} name="message" required minLength={10} maxLength={2000} rows={4} className={styles.input} placeholder="Spune-ne pe scurt cine ești și cum ai vrea să te implici." />}
    </Field>
    {/* Honeypot: off-screen and skipped by keyboard and screen readers. */}
    <div className={styles.trap} aria-hidden="true">
      <label htmlFor="join-website">Website</label>
      <input id="join-website" name="website" tabIndex={-1} autoComplete="off" />
    </div>
    <div className={styles.footer}>
      <button type="submit" className={styles.submit} disabled={status.kind === 'sending'}>
        {status.kind === 'sending' ? 'Se trimite…' : 'Trimite mesajul'} <PiPaperPlaneTiltLight aria-hidden="true" />
      </button>
      <p className={styles.note}>Folosim datele doar ca să-ți răspundem.</p>
    </div>
    {status.kind === 'error' && <p role="alert" className={styles.error}>{status.message}</p>}
  </form>
}
