import Image from 'next/image'
import Link from 'next/link'
import { FaArrowRight } from 'react-icons/fa'
import styles from '@/components/asociatie/AssociationHome.module.css'
import { getAppSettings } from '@/lib/settings'
import { getActiveEdition } from '@/lib/editions'
import { congressHeroAction } from '@/lib/congress-cta'

export default async function CongressPage() {
  const [settings, edition] = await Promise.all([getAppSettings(), getActiveEdition()])
  const action = congressHeroAction({ hasActiveEdition: edition !== null, paymentsEnabled: settings.paymentsEnabled, workshopsVisible: settings.workshopVisibleToPublic })
  const cards = [
    ['Informații utile', 'Tot ce trebuie să știi despre participare și desfășurarea congresului.', '/congres/info'],
    ['Programul congresului', 'Consultă programul arhivat al ediției 2025.', '/congres/program'],
    ['Comunicări științifice', edition ? 'Pregătește lucrarea și consultă ghidul de redactare a abstractelor.' : 'Consultă ghidul de redactare a abstractelor folosit la ediția 2025.', '/congres/ghid'],
  ]
  return <><section className={styles.hero}><Image src="/old/3.jpeg" alt="" fill priority sizes="100vw" className={styles.heroPhoto} /><div className={styles.heroShade} /><div className={styles.heroContent}><p className={styles.heroEyebrow}>Un proiect al Asociației Studenților în Medicină Militară</p><h1>MIMESISS</h1><p className="congress-hero-copy">Military Medicine Scientific Session for Students</p><Link href={action.href} className={styles.button}>{action.label} <FaArrowRight aria-hidden="true" /></Link></div></section><div className="public-page"><p className="public-intro">Un spațiu de învățare, dialog și practică pentru studenții pasionați de medicina militară. Conferințe, workshopuri și comunicări științifice, organizate de ASMM.</p><div className="public-grid">{cards.map(([title,description,href]) => <article className="public-card" key={href}><h2>{title}</h2><p>{description}</p><Link href={href} className="public-link">Află mai multe</Link></article>)}</div><div className="archive-note mt-12">{edition ? 'Programul disponibil pe site aparține ediției 2025. Disponibilitatea atelierelor și înscrierilor este afișată în secțiunea Ateliere.' : 'Ediția 2025 s-a încheiat, iar următoarea ediție nu a fost încă anunțată. Paginile congresului păstrează arhiva ediției 2025.'}</div><Link href="/congres/editii" className="public-link">Descoperă edițiile anterioare</Link></div></>
}
