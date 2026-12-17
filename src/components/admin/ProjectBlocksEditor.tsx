'use client'

import Image from 'next/image'
import { useId, useState, type ReactNode } from 'react'
import { PiArrowDown, PiArrowUp, PiPlus, PiTrash } from 'react-icons/pi'

import { blockDescriptions, blockLabels, emptyBlock, MAX_BLOCKS, type BlockOf, type ProjectBlock, type ProjectBlockType } from '@/lib/project-blocks'
import { prepareMediaUpload } from '@/lib/media-upload'
import MediaLibraryPicker from './MediaLibraryPicker'

export type AlbumOption = { id: string; title: string }

const blockTypes = Object.keys(blockLabels) as ProjectBlockType[]
const smallButton = 'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/**
 * Edits the ordered list of page blocks. The whole list travels to the server
 * as one JSON field, where `parseProjectBlocks` validates it again.
 */
export default function ProjectBlocksEditor({ blocks, onChange, albums, disabled }: {
  blocks: ProjectBlock[]
  onChange: (blocks: ProjectBlock[]) => void
  albums: AlbumOption[]
  disabled?: boolean
}) {
  const [adding, setAdding] = useState(false)
  const update = (index: number, block: ProjectBlock) => onChange(blocks.map((item, i) => i === index ? block : item))
  const move = (index: number, by: number) => {
    const next = [...blocks]
    const [block] = next.splice(index, 1)
    next.splice(index + by, 0, block)
    onChange(next)
  }

  return (
    <div className="space-y-4">
      {blocks.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Pagina are doar textul de mai sus. Adaugă blocuri ca să construiești o pagină completă.</p>}
      <ol className="space-y-4">
        {blocks.map((block, index) => (
          <li key={block.id} className="rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <p className="text-sm font-semibold"><span className="mr-2 text-muted-foreground">{index + 1}.</span>{blockLabels[block.type]}</p>
              <div className="flex gap-1.5">
                <button type="button" className={smallButton} disabled={disabled || index === 0} onClick={() => move(index, -1)} aria-label={`Mută blocul ${index + 1} mai sus`}><PiArrowUp aria-hidden="true" /></button>
                <button type="button" className={smallButton} disabled={disabled || index === blocks.length - 1} onClick={() => move(index, 1)} aria-label={`Mută blocul ${index + 1} mai jos`}><PiArrowDown aria-hidden="true" /></button>
                <button type="button" className={`${smallButton} text-destructive`} disabled={disabled} onClick={() => onChange(blocks.filter((_, i) => i !== index))} aria-label={`Șterge blocul ${index + 1}, ${blockLabels[block.type]}`}><PiTrash aria-hidden="true" /></button>
              </div>
            </div>
            <div className="space-y-4 p-4">
              <BlockFields block={block} onChange={next => update(index, next)} albums={albums} disabled={disabled} />
            </div>
          </li>
        ))}
      </ol>
      {adding ? (
        <div className="rounded-xl border border-border p-4">
          <p className="mb-3 text-sm font-semibold">Ce bloc adaugi?</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {blockTypes.map(type => (
              <li key={type}><button type="button" className="w-full rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" onClick={() => { onChange([...blocks, emptyBlock(type)]); setAdding(false) }}>
                <span className="block text-sm font-semibold">{blockLabels[type]}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{blockDescriptions[type]}</span>
              </button></li>
            ))}
          </ul>
          <button type="button" className="mt-3 text-sm text-muted-foreground underline" onClick={() => setAdding(false)}>Renunță</button>
        </div>
      ) : (
        <button type="button" className="mimesiss-btn-secondary inline-flex items-center gap-2" disabled={disabled || blocks.length >= MAX_BLOCKS} onClick={() => setAdding(true)}><PiPlus aria-hidden="true" />Adaugă un bloc</button>
      )}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div><label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>{children(id)}{hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}</div>
}

function TextInput({ label, value, onChange, max, placeholder, hint }: { label: string; value: string; onChange: (value: string) => void; max: number; placeholder?: string; hint?: string }) {
  return <Field label={label} hint={hint}>{id => <input id={id} className="mimesiss-input" maxLength={max} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} />}</Field>
}

function TextArea({ label, value, onChange, max, placeholder, rows = 3 }: { label: string; value: string; onChange: (value: string) => void; max: number; placeholder?: string; rows?: number }) {
  return <Field label={label}>{id => <textarea id={id} className="mimesiss-input" maxLength={max} rows={rows} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} />}</Field>
}

/** Repeating rows (facts, cards, questions...) with add and remove. */
function Rows<T>({ items, onChange, make, max, addLabel, render, itemLabel }: {
  items: T[]; onChange: (items: T[]) => void; make: () => T; max: number; addLabel: string; itemLabel: string
  render: (item: T, set: (item: T) => void, index: number) => ReactNode
}) {
  return <div className="space-y-3">
    {items.map((item, index) => (
      <fieldset key={index} className="rounded-lg border border-border p-3">
        <legend className="px-1 text-xs font-semibold text-muted-foreground">{itemLabel} {index + 1}</legend>
        <div className="grid gap-3">{render(item, next => onChange(items.map((current, i) => i === index ? next : current)), index)}</div>
        <button type="button" className="mt-2 text-xs text-destructive underline" onClick={() => onChange(items.filter((_, i) => i !== index))}>Elimină</button>
      </fieldset>
    ))}
    {items.length < max && <button type="button" className={smallButton} onClick={() => onChange([...items, make()])}><PiPlus aria-hidden="true" />{addLabel}</button>}
  </div>
}

function ImageInput({ label, value, onChange }: { label: string; value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const id = useId()
  async function upload(file?: File) {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const body = await prepareMediaUpload(file)
      const response = await fetch('/api/admin/project-images', { method: 'POST', headers: { 'Content-Type': body.type, 'x-file-name': encodeURIComponent(file.name) }, body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Încărcarea a eșuat.')
      onChange(result.url)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Încărcarea a eșuat. Încearcă din nou.') }
    finally { setBusy(false) }
  }
  return <div>
    <p className="mb-1.5 text-sm font-medium">{label}</p>
    <div className="flex flex-wrap items-center gap-3">
      <span className="relative h-14 w-14 flex-none overflow-hidden rounded-full bg-muted">{value && <Image src={value} alt="" fill unoptimized sizes="56px" className="object-cover" />}</span>
      <label htmlFor={id} className={`${smallButton} cursor-pointer`}>{busy ? 'Se încarcă…' : 'Încarcă'}<input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={event => { void upload(event.target.files?.[0]); event.target.value = '' }} /></label>
      <MediaLibraryPicker buttonLabel="Din bibliotecă" disabled={busy} onSelect={photo => onChange(photo.url)} />
      {value && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => onChange('')}>Elimină</button>}
    </div>
    {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
  </div>
}

function BlockFields({ block, onChange, albums, disabled }: { block: ProjectBlock; onChange: (block: ProjectBlock) => void; albums: AlbumOption[]; disabled?: boolean }) {
  const set = <T extends ProjectBlock>(patch: Partial<T>) => onChange({ ...block, ...patch } as ProjectBlock)
  const titleField = <TextInput label="Titlul secțiunii" value={block.title} max={120} onChange={title => set({ title })} placeholder={block.type === 'cta' ? 'ex. Rezervă-ți locul' : 'Opțional'} />

  switch (block.type) {
    case 'text': return <>{titleField}<TextArea label="Text" rows={6} max={8000} value={block.body} onChange={body => set<BlockOf<'text'>>({ body })} placeholder="Separă paragrafele printr-un rând gol." /></>
    case 'facts': return <>{titleField}<Rows itemLabel="Informația" addLabel="Adaugă o informație" max={8} items={block.items} make={() => ({ label: '', value: '' })} onChange={items => set<BlockOf<'facts'>>({ items })} render={(item, setItem) => <div className="grid gap-3 sm:grid-cols-[1fr_2fr]"><TextInput label="Etichetă" max={40} value={item.label} placeholder="ex. Când" onChange={label => setItem({ ...item, label })} /><TextInput label="Valoare" max={160} value={item.value} placeholder="ex. 14–16 martie 2027" onChange={value => setItem({ ...item, value })} /></div>} /></>
    case 'highlights': return <>{titleField}<Rows itemLabel="Cardul" addLabel="Adaugă un card" max={4} items={block.items} make={() => ({ title: '', body: '' })} onChange={items => set<BlockOf<'highlights'>>({ items })} render={(item, setItem) => <><TextInput label="Titlu" max={80} value={item.title} onChange={title => setItem({ ...item, title })} /><TextArea label="Text" max={400} rows={2} value={item.body} onChange={body => setItem({ ...item, body })} /></>} /></>
    case 'schedule': return <>{titleField}<Rows itemLabel="Ziua" addLabel="Adaugă o zi" max={7} items={block.days} make={() => ({ label: '', rows: [{ time: '', title: '', note: '' }] })} onChange={days => set<BlockOf<'schedule'>>({ days })} render={(day, setDay) => <>
      <TextInput label="Numele zilei" max={60} value={day.label} placeholder="ex. Vineri, 14 martie" onChange={label => setDay({ ...day, label })} />
      <Rows itemLabel="Activitatea" addLabel="Adaugă o activitate" max={20} items={day.rows} make={() => ({ time: '', title: '', note: '' })} onChange={rows => setDay({ ...day, rows })} render={(row, setRow) => <div className="grid gap-3 sm:grid-cols-[7rem_1fr]"><TextInput label="Ora" max={20} value={row.time} placeholder="09:30" onChange={time => setRow({ ...row, time })} /><TextInput label="Activitate" max={120} value={row.title} onChange={title => setRow({ ...row, title })} /><div className="sm:col-span-2"><TextInput label="Notă" max={200} value={row.note} placeholder="Opțional, ex. sala sau invitatul" onChange={note => setRow({ ...row, note })} /></div></div>} />
    </>} /></>
    case 'people': return <>{titleField}<Rows itemLabel="Persoana" addLabel="Adaugă o persoană" max={16} items={block.people} make={() => ({ name: '', role: '', image: '' })} onChange={people => set<BlockOf<'people'>>({ people })} render={(person, setPerson) => <><div className="grid gap-3 sm:grid-cols-2"><TextInput label="Nume" max={80} value={person.name} onChange={name => setPerson({ ...person, name })} /><TextInput label="Rol" max={80} value={person.role} placeholder="ex. Coordonator" onChange={role => setPerson({ ...person, role })} /></div><ImageInput label="Fotografie" value={person.image} onChange={image => setPerson({ ...person, image })} /></>} /></>
    case 'gallery': return <>{titleField}
      <Field label="Album din Galeria MIMESISS" hint="Fotografiile publicate din album apar după cele alese mai jos.">{id => <select id={id} className="mimesiss-input" value={block.albumId} disabled={disabled} onChange={event => set<BlockOf<'gallery'>>({ albumId: event.target.value })}><option value="">Fără album</option>{albums.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}</select>}</Field>
      <Rows itemLabel="Fotografia" addLabel="Adaugă o fotografie" max={24} items={block.photos} make={() => ({ url: '', alt: '' })} onChange={photos => set<BlockOf<'gallery'>>({ photos })} render={(photo, setPhoto) => <><ImageInput label="Imagine" value={photo.url} onChange={url => setPhoto({ ...photo, url })} /><TextInput label="Descriere pentru cititoare de ecran" max={160} value={photo.alt} placeholder="ex. Participanți la atelierul de suturi" onChange={alt => setPhoto({ ...photo, alt })} /></>} />
    </>
    case 'cta': return <>{titleField}<TextArea label="Text" max={400} rows={2} value={block.body} onChange={body => set<BlockOf<'cta'>>({ body })} placeholder="Opțional, o propoziție" /><div className="grid gap-3 sm:grid-cols-2"><TextInput label="Textul butonului" max={40} value={block.label} placeholder="ex. Cumpără bilet" onChange={label => set<BlockOf<'cta'>>({ label })} /><TextInput label="Linkul butonului" max={500} value={block.href} placeholder="/payment" hint="O pagină a site-ului (/payment, /contact) sau o adresă https://." onChange={href => set<BlockOf<'cta'>>({ href })} /></div></>
    case 'faq': return <>{titleField}<Rows itemLabel="Întrebarea" addLabel="Adaugă o întrebare" max={15} items={block.items} make={() => ({ question: '', answer: '' })} onChange={items => set<BlockOf<'faq'>>({ items })} render={(item, setItem) => <><TextInput label="Întrebare" max={200} value={item.question} onChange={question => setItem({ ...item, question })} /><TextArea label="Răspuns" max={1500} value={item.answer} onChange={answer => setItem({ ...item, answer })} /></>} /></>
    case 'partners': return <>{titleField}<p className="text-sm text-muted-foreground">Se afișează automat partenerii marcați ca vizibili în Admin → Parteneri.</p></>
  }
}
