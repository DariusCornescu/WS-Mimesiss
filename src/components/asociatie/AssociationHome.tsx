import Image from 'next/image'
import Link from 'next/link'
import { FaArrowRight, FaInstagram } from 'react-icons/fa'
import type { ProjectCard } from '@/lib/projects'
import type { Partner } from '@/lib/partner-types'
import type { UpcomingEvent } from '@/lib/events'
import { associationMission, associationPillars, associationStats } from '@/lib/association-content'
import { homeCards, homeHeroActions, type HomeCard } from '@/lib/home-highlights'
import Countdown from '@/components/ui/Countdown'
import PartnerMarquee from './PartnerMarquee'
import styles from './AssociationHome.module.css'

const INSTAGRAM_URL = 'https://www.instagram.com/asmm.bucuresti?igsh=MWExZHc0Y3hrNWh1bg=='

const rangeFormat = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })

function eventDates(event: UpcomingEvent) {
  if (!event.startDate) return 'Data va fi anunțată'
  const start = new Date(event.startDate)
  const end = event.endDate ? new Date(event.endDate) : null
  return end && end.getTime() !== start.getTime() ? rangeFormat.formatRange(start, end) : rangeFormat.format(start)
}

function projectKicker(project: ProjectCard) {
  return project.kicker || (project.kind === 'congress' ? 'Congres ASMM' : project.kind === 'announcement' ? 'Anunț ASMM' : 'Proiect ASMM')
}

function Cover({ src, x, y }: { src?: string; x?: number; y?: number }) {
  // Without a cover, show the association mark instead of an empty box.
  return <div className={styles.cardImage} data-empty={src ? undefined : ''}>
    {src
      ? <Image src={src} alt="" fill sizes="(max-width: 899px) 82vw, 33vw" className={styles.cover} style={{ objectPosition: `${x ?? 50}% ${y ?? 50}%` }} />
      : <Image src="/icons/asmm.png" alt="" width={160} height={42} className={styles.coverMark} />}
  </div>
}

/** The whole card is one link (a stretched title link); an event's ticket action sits above it. */
function HomeCardItem({ card, countdownId }: { card: HomeCard; countdownId?: string }) {
  if (card.kind === 'project') {
    const { project } = card
    return <article className={styles.card}>
      <Cover src={project.coverImage} x={project.coverPositionX} y={project.coverPositionY} />
      <div className={styles.cardBody}>
        <p className={styles.cardKicker}>{projectKicker(project)}</p>
        <h3><Link href={project.href} className={styles.cardLink}>{project.title}</Link></h3>
        <p className={styles.cardSummary}>{project.summary}</p>
      </div>
    </article>
  }
  const { event } = card
  const live = event.status === 'active'
  return <article className={styles.card} data-theme={event.theme}>
    <Cover src={event.coverImage} x={event.coverPositionX} y={event.coverPositionY} />
    <div className={styles.cardBody}>
      <p className={styles.cardKicker}>{live ? 'În desfășurare' : event.projectTitle}</p>
      <h3><Link href={event.href} className={styles.cardLink}>{event.title}</Link></h3>
      <p className={styles.cardWhen}>{eventDates(event)}</p>
      {event.note && <p className={styles.cardNote}>{event.note}</p>}
      {event.id === countdownId && event.startDate && <div className={styles.cardTimer}>
        <Countdown
          target={event.startDate}
          label={`Timp rămas până la ${event.title}`}
          caption={<p className={styles.cardTimerLabel}>Începe în</p>}
          done={<p className={styles.cardLive}>Se desfășoară acum</p>}
        />
      </div>}
      {event.action && <Link href={event.action.href} className={styles.cardAction}>{event.action.label} <FaArrowRight aria-hidden="true" /></Link>}
    </div>
  </article>
}

export default function AssociationHome({ projects, partners = [], events = [] }: { projects: ProjectCard[]; partners?: Partner[]; events?: UpcomingEvent[] }) {
  const { primary, secondary } = homeHeroActions(events)
  const cards = homeCards(events, projects)
  // Only the nearest dated edition that has not started counts down.
  const countdownId = events.find(event => event.startDate && event.status === 'upcoming')?.id
  return (
    <div className={styles.home} id="continut" tabIndex={-1}>
      <section className={styles.hero} aria-labelledby="association-title">
        <Image src="/home/echipa-mimesiss-2025.jpg" alt="" fill priority sizes="100vw" className={styles.heroPhoto} />
        <div className={styles.heroShade} />
        <div className={styles.heroContent}>
          <p className={styles.heroEyebrow}>Asociația Studenților în Medicină Militară</p>
          <h1 id="association-title">Împreună, dincolo<br className={styles.desktopBreak} /> de amfiteatru.</h1>
          <div className={styles.heroActions}>
            <Link href={primary.href} className={styles.button}>{primary.label} <FaArrowRight aria-hidden="true" /></Link>
            <Link href={secondary.href} className={styles.heroSecondary}>{secondary.label}</Link>
          </div>
        </div>
      </section>
      <div className={styles.energyBand} aria-label="Medicină, comunitate, experiențe, împreună">
        <div className={styles.energyBandInner}>
          <span>Medicină</span>
          <span>Comunitate</span>
          <span>Experiențe</span>
          <span>Împreună</span>
        </div>
      </div>
      <section data-entrance id="evenimente" aria-labelledby="events-title" className={styles.events}>
        <div className={styles.sectionHeading}>
          <div><p className={styles.eyebrow}>Ce urmează</p><h2 id="events-title">Evenimente și proiecte</h2></div>
          <Link href="/proiecte" className={styles.textLink}>Toate proiectele <FaArrowRight aria-hidden="true" /></Link>
        </div>
        {cards.length > 0 ? <ul className={styles.rail} aria-labelledby="events-title">
          {cards.map(card => <li key={card.id}><HomeCardItem card={card} countdownId={countdownId} /></li>)}
        </ul> : <div className={styles.eventsEmpty}>
          <div>
            <h3>Pregătim următoarele evenimente.</h3>
            <p>Datele noilor workshopuri, conferințe și ale următoarei ediții MIMESISS apar aici imediat ce sunt anunțate. Până atunci, urmărește-ne pe Instagram.</p>
          </div>
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={styles.textLink}><FaInstagram aria-hidden="true" /> @asmm.bucuresti</a>
        </div>}
      </section>
      <section data-entrance className={styles.about} aria-labelledby="about-title">
        <div className={styles.aboutIntro}>
          <div><p className={styles.eyebrow}>Despre noi</p><h2 id="about-title">Studenți care învață<br />unii de la alții.</h2></div>
          <div>
            <p className={styles.aboutLead}>{associationMission}</p>
            <dl className={styles.stats}>
              {associationStats.map(stat => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}
            </dl>
          </div>
        </div>
        <ul className={styles.pillars}>
          {associationPillars.map((pillar, index) => <li key={pillar.title}>
            <span className={styles.pillarIndex} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <h3>{pillar.title}</h3>
            <p>{pillar.text}</p>
          </li>)}
        </ul>
        <div className={styles.aboutActions}>
          <Link href="/despre" className={styles.button}>Cunoaște asociația <FaArrowRight aria-hidden="true" /></Link>
          <Link href="/despre#implica-te" className={styles.textLink}>Cum te poți implica <FaArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
      <PartnerMarquee partners={partners} />
      <section className={styles.contact} aria-labelledby="contact-title"><div><p className={styles.contactEyebrow}>Hai să vorbim</p><h2 id="contact-title">Ai o idee? Construim împreună.</h2></div><Link href="/contact" className={styles.button}>Contactează-ne <FaArrowRight aria-hidden="true" /></Link></section>
    </div>
  )
}
