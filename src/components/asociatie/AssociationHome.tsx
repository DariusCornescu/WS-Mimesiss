import Image from 'next/image'
import Link from 'next/link'
import { FaArrowRight, FaInstagram } from 'react-icons/fa'
import { PiCompassLight, PiHandshakeLight, PiStethoscopeLight, PiUsersThreeLight } from 'react-icons/pi'
import type { IconType } from 'react-icons'
import type { ProjectCard } from '@/lib/projects'
import type { Partner } from '@/lib/partner-types'
import type { UpcomingEvent } from '@/lib/events'
import { homeCards, homeHeroActions, type HomeCard } from '@/lib/home-highlights'
import Countdown from '@/components/ui/Countdown'
import PartnerMarquee from './PartnerMarquee'
import AboutShowcase from './AboutShowcase'
import styles from './AssociationHome.module.css'

const INSTAGRAM_URL = 'https://www.instagram.com/asmm.bucuresti?igsh=MWExZHc0Y3hrNWh1bg=='

const ENERGY: Array<{ label: string; icon: IconType }> = [
  { label: 'Medicină', icon: PiStethoscopeLight },
  { label: 'Comunitate', icon: PiUsersThreeLight },
  { label: 'Experiențe', icon: PiCompassLight },
  { label: 'Împreună', icon: PiHandshakeLight },
]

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
      <div className={styles.energyBand}>
        <ul className={styles.energyBandInner} aria-label="Valorile ASMM">
          {ENERGY.map(({ label, icon: Icon }) => <li key={label}>
            <span className={styles.energyIcon} aria-hidden="true"><Icon /></span>
            <span>{label}</span>
          </li>)}
        </ul>
      </div>
      <section data-entrance id="evenimente" aria-labelledby="events-title" className={styles.events}>
        <div className={styles.sectionHeading}>
          <h2 id="events-title" className={styles.eyebrow}>Ce urmează</h2>
          <Link href="/proiecte" className={styles.textLink}>Toate proiectele <FaArrowRight aria-hidden="true" /></Link>
        </div>
        {cards.length > 0 ? <ul className={styles.rail} aria-labelledby="events-title">
          {cards.map(card => <li key={card.id}><HomeCardItem card={card} countdownId={countdownId} /></li>)}
        </ul> : <div className={styles.eventsEmpty}>
          <div>
            <h3>Pregătim următoarele evenimente.</h3>
            <p>Datele noilor conferințe și ale următoarei ediții MIMESISS apar aici imediat ce sunt anunțate. Până atunci, urmărește-ne pe Instagram.</p>
          </div>
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={styles.textLink}><FaInstagram aria-hidden="true" /> @asmm.bucuresti</a>
        </div>}
      </section>
      <div data-entrance className={styles.aboutWrap}>
        <AboutShowcase id="home-about" eyebrow="Despre noi" actions={<>
          <Link href="/despre" className={styles.button}>Cunoaște asociația <FaArrowRight aria-hidden="true" /></Link>
          <Link href="/despre#implica-te" className={styles.textLink}>Cum te poți implica <FaArrowRight aria-hidden="true" /></Link>
        </>} />
      </div>
      <PartnerMarquee partners={partners} />
    </div>
  )
}
