'use client'

import Image from 'next/image'
import { useId, useRef, useState } from 'react'
import { PiEye, PiX } from 'react-icons/pi'

import ProjectBlocks from '@/components/asociatie/ProjectBlocks'
import { blockLabels, projectTemplates, type ProjectBlock, type ProjectTemplate } from '@/lib/project-blocks'
import { templateExamples } from '@/lib/project-template-examples'

export type TemplateStart = {
  kind: ProjectTemplate['kind']
  kicker: string
  blocks: ProjectBlock[]
  /** Present when the editor starts from the filled example rather than the empty template. */
  example?: { title: string; summary: string; coverImage: string }
}

const cardButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/**
 * Template cards with a full example behind each one, so whoever publishes can
 * see the finished page before choosing. Without `onStart` it only browses
 * (used while editing, where starting over would discard work).
 */
export default function ProjectTemplatePicker({ onStart, onSimple }: { onStart?: (start: TemplateStart) => void; onSimple?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [open, setOpen] = useState<ProjectTemplate | null>(null)
  // Built once per opening so the example's block ids stay stable while it is shown.
  const [exampleBlocks, setExampleBlocks] = useState<ProjectBlock[]>([])
  const show = (template: ProjectTemplate) => { setOpen(template); setExampleBlocks(templateExamples[template.id].blocks()); queueMicrotask(() => dialog.current?.showModal()) }
  const close = () => { dialog.current?.close(); setOpen(null) }
  const example = open ? templateExamples[open.id] : null

  return <>
    <ul className="grid gap-3 sm:grid-cols-2">
      {projectTemplates.map(template => {
        const sections = template.build().map(block => blockLabels[block.type])
        return <li key={template.id} className="flex flex-col rounded-xl border border-border p-4">
          <span className="block font-semibold">{template.name}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{template.description}</span>
          <span className="mt-3 block text-xs text-muted-foreground">{sections.join(' · ')}</span>
          <span className="mt-4 flex flex-wrap gap-2 pt-1">
            <button type="button" className={`${cardButton} border border-border hover:bg-muted`} onClick={() => show(template)}><PiEye aria-hidden="true" />Vezi exemplul</button>
            {onStart && <button type="button" className={`${cardButton} bg-primary text-primary-foreground hover:bg-primary/90`} onClick={() => onStart({ kind: template.kind, kicker: template.kicker, blocks: template.build() })}>Folosește șablonul</button>}
          </span>
        </li>
      })}
      {onSimple && <li><button type="button" className="h-full w-full rounded-xl border border-dashed border-border p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" onClick={onSimple}><span className="block font-semibold">Pagină simplă</span><span className="mt-1 block text-sm text-muted-foreground">Doar titlu, text și o fotografie, ca până acum.</span></button></li>}
    </ul>

    <dialog ref={dialog} aria-labelledby={titleId} onClose={() => setOpen(null)} onClick={event => { if (event.target === event.currentTarget) close() }} className="m-auto max-h-[90dvh] w-[min(64rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60">
      {open && example && <div className="flex max-h-[90dvh] flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div><p className="text-xs font-bold uppercase tracking-widest text-accent">Exemplu · {open.name}</p><p className="text-sm text-muted-foreground">Așa arată pagina publicată. Textele și numele sunt inventate.</p></div>
          <div className="flex gap-2">
            {onStart && <button type="button" className={`${cardButton} bg-primary text-primary-foreground hover:bg-primary/90`} onClick={() => { onStart({ kind: open.kind, kicker: open.kicker, blocks: exampleBlocks, example: { title: example.title, summary: example.summary, coverImage: example.coverImage } }); close() }}>Pornește de la acest exemplu</button>}
            <button type="button" className={`${cardButton} border border-border hover:bg-muted`} onClick={close} aria-label="Închide exemplul"><PiX aria-hidden="true" /></button>
          </div>
        </div>
        <div className="public-site overflow-y-auto bg-background text-foreground">
          <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">{open.kicker || (open.kind === 'announcement' ? 'Anunț ASMM' : 'Proiect ASMM')}</p>
            <h2 id={titleId} className="mt-2 text-3xl font-semibold sm:text-4xl">{example.title}</h2>
            <div className="relative mt-6 aspect-[16/8] overflow-hidden rounded-xl bg-card"><Image src={example.coverImage} alt="" fill sizes="(max-width: 1024px) 100vw, 64rem" className="object-cover" /></div>
            <p className="public-intro mt-8">{example.summary}</p>
            <ProjectBlocks blocks={exampleBlocks} partners={[]} />
          </div>
        </div>
      </div>}
    </dialog>
  </>
}
