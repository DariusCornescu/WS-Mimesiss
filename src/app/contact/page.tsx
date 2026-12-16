import HeaderContent from '@/components/ui/HeaderContent'
import { PiArrowUpRightLight, PiEnvelopeSimpleLight, PiFacebookLogoLight, PiInstagramLogoLight, PiPhoneLight } from 'react-icons/pi'
import styles from './page.module.css'

export const metadata = { title: 'Contact', description: 'Date de contact ale Asociației Studenților în Medicină Militară.' }

const EMAIL = 'office.asmm@gmail.com'

const people = [
  { role: 'Președinte ASMM', name: 'Boșcă Mihai Iulian', href: 'tel:0742138755', label: '0742 138 755', phone: true },
  { role: 'Secretar General', name: 'Oncel Mara Elena', href: 'tel:0753642438', label: '0753 642 438', phone: true },
  { role: 'Relații externe și parteneriate', name: 'Nebunu Andrada Daniela', href: `mailto:${EMAIL}`, label: EMAIL, phone: false },
]

const socials = [
  { name: 'Instagram', handle: '@asmm.bucuresti', href: 'https://www.instagram.com/asmm.bucuresti?igsh=MWExZHc0Y3hrNWh1bg==', icon: PiInstagramLogoLight },
  { name: 'Facebook', handle: 'ASMM București', href: 'https://www.facebook.com/share/1CmCN8trYg/?mibextid=wwXIfr', icon: PiFacebookLogoLight },
]

export default function ContactPage() {
  return <>
    <HeaderContent compact title="Hai să vorbim." breadcrumbLabel="Contact" />
    <div className={styles.page}>
      <div className={styles.layout}>
        <section className={styles.mail} aria-labelledby="mail-title">
          <p className={styles.mailEyebrow}>E-mail oficial</p>
          <h2 id="mail-title" className={styles.mailTitle}>Ai o întrebare, o idee sau vrei să colaborăm?</h2>
          <p className={styles.mailText}>Scrie-ne despre proiecte, participare, idei și parteneriate. Îți răspunde echipa ASMM.</p>
          <a href={`mailto:${EMAIL}`} className={styles.mailLink}>
            <PiEnvelopeSimpleLight aria-hidden="true" />
            <span>{EMAIL}</span>
          </a>
        </section>
        <section aria-labelledby="people-title">
          <h2 id="people-title" className={styles.eyebrow}>Persoane de contact</h2>
          <ul className={styles.people}>
            {people.map(person => <li key={person.role}>
              <div>
                <p className={styles.role}>{person.role}</p>
                <p className={styles.name}>{person.name}</p>
              </div>
              <a href={person.href} className={styles.reach} aria-label={`${person.phone ? 'Sună' : 'Scrie'}: ${person.name}, ${person.label}`}>
                {person.phone ? <PiPhoneLight aria-hidden="true" /> : <PiEnvelopeSimpleLight aria-hidden="true" />}
                <span>{person.label}</span>
              </a>
            </li>)}
          </ul>
        </section>
      </div>
      <section className={styles.social} aria-labelledby="social-title">
        <h2 id="social-title" className={styles.eyebrow}>Urmărește activitatea ASMM</h2>
        <ul className={styles.socialList}>
          {socials.map(({ name, handle, href, icon: Icon }) => <li key={name}>
            <a href={href} target="_blank" rel="noopener noreferrer" className={styles.socialCard}>
              <span className={styles.socialIcon} aria-hidden="true"><Icon /></span>
              <span className={styles.socialCopy}><strong>{name}</strong><span>{handle}</span></span>
              <PiArrowUpRightLight className={styles.socialArrow} aria-hidden="true" />
              <span className="sr-only">(se deschide într-o filă nouă)</span>
            </a>
          </li>)}
        </ul>
      </section>
    </div>
  </>
}
