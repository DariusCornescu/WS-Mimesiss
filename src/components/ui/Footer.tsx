import Image from 'next/image'
import Link from 'next/link'
import { FaEnvelope, FaFacebook, FaInstagram } from 'react-icons/fa'
import { PiCaretDown } from 'react-icons/pi'

const associationLinks = [
  { href: '/', label: 'Acasă' },
  { href: '/despre', label: 'Despre noi' },
  { href: '/proiecte', label: 'Proiecte' },
  { href: '/contact', label: 'Contact' },
]

const congressLinks = [
  { href: '/congres', label: 'Prezentare' },
  { href: '/congres/info', label: 'Informații' },
  { href: '/congres/workshops', label: 'Ateliere' },
  { href: '/congres/program', label: 'Program' },
  { href: '/congres/reg', label: 'Regulament' },
  { href: '/congres/ghid', label: 'Ghid abstracte' },
]

const accountLinks = [
  { href: '/auth/login', label: 'Conectare' },
  { href: '/auth/signup', label: 'Creează cont' },
  { href: '/dashboard', label: 'Contul meu' },
]

const legalLinks = [
  { href: '/termeni-si-conditii', label: 'Termeni și condiții' },
  { href: '/politica-de-confidentialitate', label: 'Politica de confidențialitate' },
]

const linkClass = 'inline-flex min-h-11 items-center lg:min-h-0 text-sm leading-6 text-[hsl(var(--brand-ivory))] transition-colors hover:text-[hsl(var(--brand-sand))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--brand-sand))]'

// Social icons are 20px glyphs inside 44px tap targets.
const iconLinkClass = `${linkClass} h-11 w-11 justify-center`

export default function Footer() {
  return (
    <footer className="w-full border-t border-[hsl(var(--brand-sand)/.22)] bg-[hsl(var(--brand-deep))] text-[hsl(var(--brand-ivory))]">
      {/* Phones: logo and socials on one row, link groups folded so the footer stays short. */}
      <div className="px-5 pb-2 pt-8 md:hidden">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="ASMM — Acasă" className="inline-block w-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--brand-sand))]">
            <Image src="/icons/asmm.png" alt="Asociația Studenților în Medicină Militară" width={268} height={70} className="h-auto w-full brightness-0 invert" />
          </Link>
          <SocialLinks className="-mr-3" />
        </div>
        <div className="mt-6 border-t border-[hsl(var(--brand-sand)/.18)]">
          <FooterAccordion title="Asociație" links={associationLinks} />
          <FooterAccordion title="MIMESISS" links={congressLinks} />
          <FooterAccordion title="Cont" links={accountLinks} />
        </div>
      </div>

      <div className="mx-auto hidden max-w-7xl gap-12 px-6 py-14 md:grid md:grid-cols-2 lg:grid-cols-[1.35fr_repeat(3,minmax(0,1fr))] lg:px-8">
        <div className="max-w-sm">
          <Link href="/" aria-label="ASMM — Acasă" className="inline-block w-64 max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--brand-sand))]">
            <Image
              src="/icons/asmm.png"
              alt="Asociația Studenților în Medicină Militară"
              width={268}
              height={70}
              className="h-auto w-full brightness-0 invert"
            />
          </Link>
          <SocialLinks className="-ml-3 mt-6" />
        </div>

        <FooterGroup title="Asociație" links={associationLinks} />
        <FooterGroup title="MIMESISS" links={congressLinks} />
        <FooterGroup title="Cont" links={accountLinks} />
      </div>

      <div className="border-t border-[hsl(var(--brand-sand)/.18)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-4 text-xs md:gap-2 md:px-6 md:py-6 leading-6 text-[hsl(var(--brand-ivory)/.7)] sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p>&copy; {new Date().getFullYear()} Asociația Studenților în Medicină Militară.</p>
          <nav aria-label="Footer — Informații legale" className="flex flex-wrap gap-x-5 md:gap-x-6">
            {legalLinks.map(link => <Link key={link.href} href={link.href} className={linkClass}>{link.label}</Link>)}
          </nav>
        </div>
      </div>
    </footer>
  )
}

function FooterGroup({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <nav aria-label={`Footer — ${title}`}>
      <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-[hsl(var(--brand-sand))]">{title}</h2>
      <ul className="lg:space-y-2.5">
        {links.map(link => (
          <li key={link.href}>
            <Link href={link.href} className={linkClass}>{link.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function SocialLinks({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <a href="mailto:office.asmm@gmail.com" aria-label="Trimite un e-mail către ASMM" className={iconLinkClass}>
        <FaEnvelope className="h-5 w-5" aria-hidden="true" />
      </a>
      <a href="https://www.instagram.com/asmm.bucuresti?igsh=MWExZHc0Y3hrNWh1bg==" target="_blank" rel="noopener noreferrer" aria-label="ASMM pe Instagram" className={iconLinkClass}>
        <FaInstagram className="h-5 w-5" aria-hidden="true" />
      </a>
      <a href="https://www.facebook.com/share/1CmCN8trYg/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" aria-label="ASMM pe Facebook" className={iconLinkClass}>
        <FaFacebook className="h-5 w-5" aria-hidden="true" />
      </a>
    </div>
  )
}

/** Native disclosure: works without JavaScript and announces its expanded state. */
function FooterAccordion({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <details className="group border-b border-[hsl(var(--brand-sand)/.18)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-[0.18em] text-[hsl(var(--brand-sand))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[hsl(var(--brand-sand))] [&::-webkit-details-marker]:hidden">
        {title}
        <PiCaretDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <nav aria-label={`Footer — ${title}`}>
        <ul className="grid grid-cols-2 gap-x-4 pb-3">
          {links.map(link => <li key={link.href}><Link href={link.href} className={linkClass}>{link.label}</Link></li>)}
        </ul>
      </nav>
    </details>
  )
}
