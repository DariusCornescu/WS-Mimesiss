import Image from 'next/image'
import Link from 'next/link'
import { FaArrowLeft, FaArrowRight, FaCalendarAlt, FaInstagram, FaMapMarkerAlt, FaUserMd } from 'react-icons/fa'
import { PATH_HREF, PATH_REGISTRATION_HREF, pathDayLabel, pathProgramme, pathProject, pathTimeRange, pathWorkshops } from '@/lib/path-project'
import styles from './PathProject.module.css'
import WorkshopDescription from './WorkshopDescription'

export const INSTAGRAM_URL = 'https://www.instagram.com/asmm.bucuresti'

/** The two days side by side, each row linking to its workshop card below. */
function PathProgramme() {
  if (pathProgramme.length === 0) return null
  return (
    <div className={styles.programme}>
      <h2 id="path-programme-title">Programul pe zile</h2>
      <div className={styles.programmeDays}>
        {pathProgramme.map(({ day, label, workshops }) => <section key={day} className={styles.programmeDay} aria-labelledby={`path-programme-${day}`}>
          <h3 id={`path-programme-${day}`}>{label}</h3>
          <ol>
            {workshops.map(workshop => <li key={workshop.slug}>
              <a href={`#${workshop.slug}`}>
                <span className={styles.programmeTime}>{pathTimeRange(workshop)}</span>
                <span className={styles.programmeTitle}>{workshop.number && <small>WS {workshop.number}</small>}{workshop.title}</span>
                {workshop.location && <span className={styles.programmePlace}><FaMapMarkerAlt aria-hidden="true" /> {workshop.location}</span>}
              </a>
            </li>)}
          </ol>
        </section>)}
      </div>
    </div>
  )
}

/** Lista completă: fiecare workshop cu medicul (sau medicii) care îl susțin. */
function PathWorkshopList() {
  if (pathWorkshops.length === 0) {
    return (
      <div className={styles.workshopsSoon}>
        <div>
          <h2>Lista se publică în curând.</h2>
          <p>Workshopurile și medicii care le susțin apar aici imediat ce sunt anunțați. Până atunci, noutățile ajung mai întâi pe Instagram.</p>
        </div>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={styles.ghostButton}><FaInstagram aria-hidden="true" /> @asmm.bucuresti</a>
      </div>
    )
  }

  return (
    <ul className={styles.workshopGrid}>
      {pathWorkshops.map(workshop => <li key={workshop.slug} id={workshop.slug} className={styles.workshop} data-entrance>
        {workshop.image && (workshop.secondDoctor?.image
          ? <div className={styles.workshopImages}>
            <div><Image src={workshop.image} alt={workshop.imageAlt ?? ''} fill sizes="(max-width: 760px) 50vw, (max-width: 1100px) 25vw, 17vw" /></div>
            <div><Image src={workshop.secondDoctor.image} alt={workshop.secondDoctor.imageAlt ?? ''} fill sizes="(max-width: 760px) 50vw, (max-width: 1100px) 25vw, 17vw" /></div>
          </div>
          : <div className={styles.workshopImage}><Image src={workshop.image} alt={workshop.imageAlt ?? ''} fill sizes="(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 33vw" /></div>)}
        <div className={styles.workshopBody}>
          <h2>{workshop.number && <small className={styles.workshopNumber}>WS {workshop.number}</small>}{workshop.title}</h2>
          <p className={styles.doctor}><FaUserMd aria-hidden="true" /><span><strong>{workshop.doctor}</strong>{workshop.doctorRole && <small>{workshop.doctorRole}</small>}</span></p>
          {workshop.secondDoctor && <p className={styles.doctor}><FaUserMd aria-hidden="true" /><span><strong>{workshop.secondDoctor.name}</strong>{workshop.secondDoctor.role && <small>{workshop.secondDoctor.role}</small>}</span></p>}
          <WorkshopDescription text={workshop.description} />
          {(workshop.day || workshop.location || workshop.seats) && <ul className={styles.workshopMeta}>
            {workshop.day && <li><FaCalendarAlt aria-hidden="true" /> {[pathDayLabel(workshop.day), pathTimeRange(workshop)].filter(Boolean).join(' · ')}</li>}
            {workshop.location && <li><FaMapMarkerAlt aria-hidden="true" /> {workshop.location}</li>}
            {workshop.seats && <li>{workshop.seats} locuri</li>}
          </ul>}
        </div>
      </li>)}
    </ul>
  )
}

/** Pagina /proiecte/path/workshops: programul complet; înscrierea are pagina ei. */
export default function PathWorkshopsPage() {
  return (
    <div className={styles.page}>
      <section className={`${styles.workshops} ${styles.workshopsPage}`} aria-labelledby="path-workshops-title">
        <div className={styles.workshopsInner}>
          <Link href={PATH_HREF} className={styles.back}><FaArrowLeft aria-hidden="true" /> Înapoi la PATH</Link>
          <div className={styles.workshopsTeaser}>
            <div className={styles.sectionHeading}>
              <p className={styles.eyebrow}>PATH · {pathProject.dateLabel}</p>
              <h1 id="path-workshops-title">Workshopuri și medici</h1>
              <p>Fiecare workshop este susținut de un medic și pune accent pe practică.</p>
            </div>
            <Link href={PATH_REGISTRATION_HREF} className={styles.primaryButton}>Cum mă înscriu <FaArrowRight aria-hidden="true" /></Link>
          </div>
          <PathProgramme />
          <PathWorkshopList />
        </div>
      </section>

      <section className={styles.contact} aria-labelledby="path-contact-title">
        <div>
          <p className={styles.contactEyebrow}>Ai o întrebare despre un workshop?</p>
          <h2 id="path-contact-title">Scrie-ne și îți răspundem.</h2>
        </div>
        <Link href="/contact" className={styles.contactButton}>Contactează-ne <FaArrowRight aria-hidden="true" /></Link>
      </section>
    </div>
  )
}
