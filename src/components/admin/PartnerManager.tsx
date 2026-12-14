'use client'

import Image from 'next/image'
import { useRef, useState, type FormEvent, type RefObject } from 'react'
import PageIntro from '@/components/ui/PageIntro'
import Sheet from '@/components/ui/Sheet'
import Field from '@/components/ui/Field'
import { prepareMediaUpload } from '@/lib/media-upload'
import type { Partner } from '@/lib/partner-types'

const emptyPartner = (): Partner => ({ id: '', name: '', logo: '', category: 'institutional', visible: false, order: 0 })
const LOGO_REQUIRED = 'Încarcă un logo înainte de salvare.'

async function request<T>(url: string, options: RequestInit): Promise<T> {
  const response = await fetch(url, options)
  const result = await response.json().catch(() => ({ error: 'Serverul nu a răspuns corect.' }))
  if (!response.ok) throw new Error(result.error || 'Operația a eșuat.')
  return result as T
}

type Target = 'draft' | 'edit'

export default function PartnerManager({ partners: initial }: { partners: Partner[] }) {
  const [partners, setPartners] = useState(initial)
  // New entries are written inline; existing ones open in a sheet next to the
  // card that was tapped, so the form is never off-screen.
  const [draft, setDraft] = useState<Partner>(emptyPartner)
  const [editing, setEditing] = useState<Partner>(emptyPartner)
  const [editOpen, setEditOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ target: Target | 'list'; message: string } | null>(null)
  const [logoError, setLogoError] = useState<Target | null>(null)
  const [notice, setNotice] = useState('')
  const draftFile = useRef<HTMLInputElement>(null)
  const editFile = useRef<HTMLInputElement>(null)
  const lock = useRef(false)

  const valueOf = (target: Target) => (target === 'draft' ? draft : editing)
  const setValueOf = (target: Target) => (target === 'draft' ? setDraft : setEditing)
  const fileOf = (target: Target) => (target === 'draft' ? draftFile : editFile)

  async function run(target: Target | 'list', action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    setNotice('')
    try { await action() }
    catch (caught) { setError({ target, message: caught instanceof Error ? caught.message : 'Operația a eșuat.' }) }
    finally { lock.current = false; setBusy(false) }
  }

  function resetDraft() {
    setDraft(emptyPartner())
    if (draftFile.current) draftFile.current.value = ''
  }

  function openEditor(partner: Partner) {
    setEditing({ ...partner })
    setError(null)
    setLogoError(null)
    setNotice('')
    if (editFile.current) editFile.current.value = ''
    setEditOpen(true)
  }

  function closeEditor() {
    if (busy) return
    setEditOpen(false)
    if (error?.target === 'edit') setError(null)
  }

  async function upload(target: Target, file: File) {
    await run(target, async () => {
      const blob = await prepareMediaUpload(file)
      const result = await request<{ url: string }>('/api/admin/project-images', {
        method: 'POST', headers: { 'Content-Type': blob.type, 'x-file-name': encodeURIComponent(file.name) }, body: blob,
      })
      setValueOf(target)(current => ({ ...current, logo: result.url }))
      if (logoError === target) setLogoError(null)
      setNotice('Logo încărcat. Salvează intrarea pentru a păstra modificarea.')
    })
    const input = fileOf(target).current
    if (input) input.value = ''
  }

  async function save(target: Target, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = valueOf(target)
    if (!value.logo) {
      setLogoError(target)
      fileOf(target).current?.focus()
      return
    }
    await run(target, async () => {
      const { id, ...values } = value
      const result = await request<{ partner: Partner }>('/api/admin/partners', {
        method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id, ...values } : values),
      })
      setPartners(current => [...current.filter(item => item.id !== result.partner.id), result.partner])
      if (target === 'draft') resetDraft()
      else setEditOpen(false)
      setNotice('Intrarea a fost salvată.')
    })
  }

  async function remove(partner: Partner) {
    if (!window.confirm(`Ștergi ${partner.name || 'această intrare'}?`)) return
    await run('list', async () => {
      await request('/api/admin/partners', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: partner.id }) })
      setPartners(current => current.filter(item => item.id !== partner.id))
      if (editing.id === partner.id) setEditOpen(false)
      setNotice('Intrarea a fost ștearsă.')
    })
  }

  const errorBox = (target: Target | 'list') => error?.target === target
    ? <p role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm">{error.message}</p>
    : null

  function renderFields(target: Target, fileRef: RefObject<HTMLInputElement | null>) {
    const value = valueOf(target)
    const setValue = setValueOf(target)
    const id = (name: string) => `partner-${target}-${name}`
    return (
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={id('category')} label="Categorie">
            {control => (
              <select {...control} className="field" value={value.category} onChange={event => setValue({ ...value, category: event.target.value as Partner['category'] })}>
                <option value="institutional">Partener instituțional</option>
                <option value="sponsor">Sponsor</option>
              </select>
            )}
          </Field>
          <Field id={id('name')} label="Nume" description="Opțional. Apare ca text alternativ al siglei.">
            {control => <input {...control} className="field" maxLength={160} autoComplete="organization" value={value.name} onChange={event => setValue({ ...value, name: event.target.value })} />}
          </Field>
          <Field id={id('logo')} label="Logo" required description="PNG, JPG sau WebP. Pentru transparență, folosește PNG sau WebP." error={logoError === target ? LOGO_REQUIRED : undefined}>
            {control => (
              <input
                {...control}
                ref={fileRef}
                className="block w-full text-base text-foreground file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border file:bg-muted file:px-4 file:text-sm file:font-semibold file:text-foreground"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={event => { const file = event.target.files?.[0]; if (file) void upload(target, file) }}
              />
            )}
          </Field>
          <Field id={id('order')} label="Ordine de afișare" description="Numerele mai mici apar primele.">
            {control => <input {...control} className="field" type="number" inputMode="numeric" min={0} max={9999} required value={value.order} onChange={event => setValue({ ...value, order: Number(event.target.value) })} />}
          </Field>
        </div>
        {value.logo && <Image src={value.logo} alt={value.name || 'Previzualizare logo'} width={200} height={150} unoptimized className="h-32 w-48 max-w-full rounded-lg border border-border bg-foreground/10 object-contain p-3" />}
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--accent))]" checked={value.visible} onChange={event => setValue({ ...value, visible: event.target.checked })} />
          Vizibil pe site — aprobat pentru publicare
        </label>
      </fieldset>
    )
  }

  return <div className="space-y-6">
    <PageIntro eyebrow="Administrare ASMM" title="Parteneri și sponsori" description="Adaugă siglele partenerilor instituționali și ale sponsorilor. Publică fiecare intrare doar după aprobare. Categoriile fără intrări vizibile sunt ascunse pe site." />
    {errorBox('list')}
    <p role="status" aria-live="polite" className="text-sm text-muted-foreground empty:hidden">{notice}</p>

    <form onSubmit={event => void save('draft', event)} noValidate className="space-y-5 rounded-xl border border-border bg-card p-4 sm:p-6" aria-labelledby="partner-draft-title">
      <h2 id="partner-draft-title" className="text-lg font-semibold">Adaugă o intrare</h2>
      {errorBox('draft')}
      {renderFields('draft', draftFile)}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary w-full sm:w-auto">{busy ? 'Se procesează…' : 'Salvează intrarea'}</button>
        <button type="button" disabled={busy} className="btn-ghost w-full sm:w-auto" onClick={() => { resetDraft(); setLogoError(null) }}>Golește formularul</button>
      </div>
    </form>

    {(['institutional', 'sponsor'] as const).map(category => {
      const items = partners.filter(item => item.category === category).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
      return <section key={category} className="space-y-3" aria-labelledby={`partners-${category}`}>
        <h2 id={`partners-${category}`} className="text-lg font-semibold">{category === 'institutional' ? 'Parteneri instituționali' : 'Sponsori'}</h2>
        {items.length === 0 && <p className="text-sm text-muted-foreground">Nu există intrări în această categorie. Secțiunea este ascunsă pe site.</p>}
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map(partner => <li key={partner.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <Image src={partner.logo} alt={partner.name || (category === 'institutional' ? 'Logo partener instituțional' : 'Logo sponsor')} width={200} height={150} unoptimized className="h-28 w-full rounded-lg bg-foreground/10 object-contain p-3" />
          <div className="min-w-0">
            <h3 className="break-words font-semibold">{partner.name || 'Fără nume'}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className={`status-chip border ${partner.visible ? 'border-success/40 text-success' : 'border-border text-muted-foreground'}`}>{partner.visible ? 'Vizibil pe site' : 'Ascuns'}</span>
              Ordine {partner.order}
            </p>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} className="btn-secondary" aria-haspopup="dialog" aria-label={`Editează ${partner.name || 'intrarea fără nume'}`} onClick={() => openEditor(partner)}>Editează</button>
            <button type="button" disabled={busy} className="btn-danger" aria-label={`Șterge ${partner.name || 'intrarea fără nume'}`} onClick={() => void remove(partner)}>Șterge</button>
          </div>
        </li>)}</ul>
      </section>
    })}

    <Sheet
      open={editOpen}
      onClose={closeEditor}
      title="Editează intrarea"
      description={editing.name || 'Intrare fără nume'}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" disabled={busy} onClick={closeEditor}>Anulează</button>
          <button type="submit" form="partner-edit-form" className="btn-primary" disabled={busy} aria-busy={busy}>{busy ? 'Se procesează…' : 'Salvează modificările'}</button>
        </div>
      }
    >
      <form id="partner-edit-form" onSubmit={event => void save('edit', event)} noValidate className="space-y-5">
        {errorBox('edit')}
        {renderFields('edit', editFile)}
      </form>
    </Sheet>
  </div>
}
