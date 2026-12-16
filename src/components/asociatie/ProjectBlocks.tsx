import Image from 'next/image'
import Link from 'next/link'
import { PiArrowRight, PiCaretDown } from 'react-icons/pi'

import { blockHasContent, type BlockOf, type ProjectBlock } from '@/lib/project-blocks'
import styles from './ProjectBlocks.module.css'

export type BlockPartner = { id: string; name: string; logo: string }
export type BlockAlbum = { id: string; title: string; photos: { url: string; alt: string }[] }

/**
 * Renders a project's content blocks. Pure and data-only, so the public page
 * and the admin preview share it: whatever the editor shows is what visitors
 * get. Empty blocks and empty rows are skipped, which lets a template be
 * published before every section is filled.
 */
export default function ProjectBlocks({ blocks, partners = [], albums = {} }: {
  blocks: ProjectBlock[]
  partners?: BlockPartner[]
  albums?: Record<string, BlockAlbum>
}) {
  // Partners and albums come from elsewhere: a block whose data is missing (or unpublished) stays hidden.
  const visible = blocks.filter(block => blockHasContent(block)
    && (block.type !== 'partners' || partners.length > 0)
    && (block.type !== 'gallery' || block.photos.some(photo => photo.url) || Boolean(albums[block.albumId]?.photos.length)))
  if (visible.length === 0) return null
  return <div className={styles.blocks}>{visible.map(block => <BlockSection key={block.id} block={block} partners={partners} albums={albums} />)}</div>
}

function BlockSection({ block, partners, albums }: { block: ProjectBlock; partners: BlockPartner[]; albums: Record<string, BlockAlbum> }) {
  const headingId = `${block.id}-title`
  const heading = block.title ? <h2 id={headingId} className={styles.heading}>{block.title}</h2> : null
  const label = block.title ? { 'aria-labelledby': headingId } : {}
  if (block.type === 'cta') return <CallToAction block={block} />
  return (
    <section className={styles.block} data-block={block.type} {...label}>
      {heading}
      {block.type === 'text' && <Paragraphs text={block.body} />}
      {block.type === 'facts' && <Facts block={block} />}
      {block.type === 'highlights' && <Highlights block={block} />}
      {block.type === 'schedule' && <Schedule block={block} />}
      {block.type === 'people' && <People block={block} />}
      {block.type === 'gallery' && <Gallery block={block} album={block.albumId ? albums[block.albumId] : undefined} />}
      {block.type === 'faq' && <Faq block={block} />}
      {block.type === 'partners' && <Partners partners={partners} />}
    </section>
  )
}

function Paragraphs({ text }: { text: string }) {
  return <div className={styles.prose}>{text.split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
}

function Facts({ block }: { block: BlockOf<'facts'> }) {
  return <dl className={styles.factList}>{block.items.filter(item => item.label && item.value).map((item, index) => <div key={index}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
}

function Highlights({ block }: { block: BlockOf<'highlights'> }) {
  const items = block.items.filter(item => item.title || item.body)
  return <ul className={styles.cards} data-count={items.length}>{items.map((item, index) => <li key={index}><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{item.title && <h3>{item.title}</h3>}{item.body && <p>{item.body}</p>}</li>)}</ul>
}

function Schedule({ block }: { block: BlockOf<'schedule'> }) {
  return <div className={styles.days}>{block.days.filter(day => day.rows.some(row => row.title)).map((day, index) => (
    <div key={index} className={styles.day}>
      {day.label && <h3>{day.label}</h3>}
      <ol>{day.rows.filter(row => row.title).map((row, rowIndex) => <li key={rowIndex}><span className={styles.time}>{row.time}</span><span><strong>{row.title}</strong>{row.note && <small>{row.note}</small>}</span></li>)}</ol>
    </div>
  ))}</div>
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('')
}

function People({ block }: { block: BlockOf<'people'> }) {
  return <ul className={styles.people}>{block.people.filter(person => person.name).map((person, index) => (
    <li key={index}>
      <span className={styles.avatar}>{person.image ? <Image src={person.image} alt="" fill sizes="112px" className="object-cover" /> : <span aria-hidden="true">{initials(person.name)}</span>}</span>
      <strong>{person.name}</strong>
      {person.role && <span>{person.role}</span>}
    </li>
  ))}</ul>
}

function Gallery({ block, album }: { block: BlockOf<'gallery'>; album?: BlockAlbum }) {
  const photos = [...block.photos.filter(photo => photo.url), ...(album?.photos ?? [])].slice(0, 12)
  if (photos.length === 0) return null
  return <>
    <ul className={styles.gallery}>{photos.map((photo, index) => <li key={`${photo.url}-${index}`}><Image src={photo.url} alt={photo.alt} fill sizes="(max-width: 640px) 50vw, 33vw" className="object-cover" /></li>)}</ul>
    {album && <Link href={`/congres/gallery/${album.id}`} className="public-link mt-8">Vezi tot albumul „{album.title}” <PiArrowRight aria-hidden="true" /></Link>}
  </>
}

function Faq({ block }: { block: BlockOf<'faq'> }) {
  return <div className={styles.faq}>{block.items.filter(item => item.question && item.answer).map((item, index) => (
    <details key={index}><summary>{item.question}<PiCaretDown aria-hidden="true" /></summary><Paragraphs text={item.answer} /></details>
  ))}</div>
}

function Partners({ partners }: { partners: BlockPartner[] }) {
  return <ul className={styles.partners}>{partners.map(partner => <li key={partner.id}><Image src={partner.logo} alt={partner.name} width={160} height={80} /></li>)}</ul>
}

function CallToAction({ block }: { block: BlockOf<'cta'> }) {
  const external = block.href.startsWith('https://')
  const headingId = `${block.id}-title`
  return (
    <section className={`${styles.block} ${styles.cta}`} {...(block.title ? { 'aria-labelledby': headingId } : {})}>
      <div>
        {block.title && <h2 id={headingId} className={styles.heading}>{block.title}</h2>}
        {block.body && <p>{block.body}</p>}
      </div>
      {external
        ? <a href={block.href} className={styles.ctaButton} rel="noopener noreferrer" target="_blank">{block.label}<PiArrowRight aria-hidden="true" /><span className="sr-only"> (se deschide într-o filă nouă)</span></a>
        : <Link href={block.href} className={styles.ctaButton}>{block.label}<PiArrowRight aria-hidden="true" /></Link>}
    </section>
  )
}
