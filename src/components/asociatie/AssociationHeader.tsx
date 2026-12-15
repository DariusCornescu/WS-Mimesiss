'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { FaBars, FaChevronDown, FaTimes, FaUser, FaArrowRight } from 'react-icons/fa'
import { PATH_COVER, PATH_HREF } from '@/lib/path-project'
import { isPublicPath } from '@/lib/public-routes'
import styles from './AssociationHeader.module.css'

const links = [
  { href: '/', label: 'Acasă' },
  { href: '/despre', label: 'Despre noi' },
  { href: '/proiecte', label: 'Proiecte' },
  { href: '/congres', label: 'MIMESISS' },
  { href: '/contact', label: 'Contact' },
]

const projectLinks: { href: string; label: string; image: string; badge?: string }[] = [
  { href: '/proiecte/mimesiss', label: 'MIMESISS', image: '/project-stories/neural-space/photo-1.webp' },
  { href: PATH_HREF, label: 'PATH', image: PATH_COVER, badge: 'Nou' },
  { href: '/proiecte/balul-bobocilor', label: 'Balul bobocilor', image: '/project-stories/originals/ball/img-9112-355bf49.webp' },
  { href: '/proiecte/cortul-imm', label: 'Cortul IMM', image: '/project-stories/originals/tent/photo-2026-10-10-10-44-29-3-jpg-20a4e92.webp' },
]

const congressLinks = [
  { href: '/congres', label: 'Prezentare' },
  { href: '/congres/info', label: 'Informații' },
  { href: '/congres/program', label: 'Program' },
  { href: '/congres/workshops', label: 'Ateliere' },
  { href: '/congres/editii', label: 'Ediții anterioare' },
  { href: '/congres/gallery', label: 'Galerie' },
  { href: '/congres/reg', label: 'Regulament' },
  { href: '/congres/ghid', label: 'Ghid abstracte' },
]

/** `ticketHref` adds a "Bilete" entry to the main and mobile navigation while tickets are on sale. */
export default function AssociationHeader({ ticketHref }: { ticketHref?: string } = {}) {
  const pathname = usePathname()
  const [openPath, setOpenPath] = useState<string | null>(null)
  const [congressOpen, setCongressOpen] = useState(false)
  // null until /api/session answers; the account controls stay empty meanwhile.
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuPanelRef = useRef<HTMLDialogElement>(null)
  const congressNavRef = useRef<HTMLElement>(null)
  const refreshSessionRef = useRef<() => void>(() => {})
  const previousPathRef = useRef(pathname)
  const open = openPath === pathname
  const inCongress = pathname.startsWith('/congres')
  const primaryLinks = ticketHref ? [...links, { href: ticketHref, label: 'Bilete' }] : links

  useEffect(() => {
    let controller: AbortController | undefined
    const refresh = async () => {
      controller?.abort()
      controller = new AbortController()
      try {
        const response = await fetch('/api/session', { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error('Session lookup failed')
        const session: unknown = await response.json()
        if (!session || typeof session !== 'object' || !('signedIn' in session) || typeof session.signedIn !== 'boolean') throw new Error('Invalid session response')
        setSignedIn(session.signedIn)
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
        // Offer sign-in rather than an account link that may not work; the
        // dashboard sends a signed-in visitor straight through anyway.
        setSignedIn(false)
      }
    }
    const onFocus = () => { void refresh() }
    refreshSessionRef.current = onFocus
    void refresh()
    window.addEventListener('focus', onFocus)
    return () => { controller?.abort(); window.removeEventListener('focus', onFocus); refreshSessionRef.current = () => {} }
  }, [])

  // The session can only change in the account area (sign-in, sign-out), so
  // re-check when leaving it instead of on every navigation.
  useEffect(() => {
    const previous = previousPathRef.current
    previousPathRef.current = pathname
    if (previous !== pathname && !isPublicPath(previous)) refreshSessionRef.current()
  }, [pathname])

  // On phones the congress links are a horizontally scrolling chip row; keep the
  // current page's chip in view without scrolling the page itself.
  useEffect(() => {
    const nav = congressNavRef.current
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return
    nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2
  }, [pathname])

  const isPrimaryActive = (href: string) => (
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
  )

  const isCongressActive = (href: string) => (
    href === '/congres' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
  )

  const closeMenu = () => {
    setOpenPath(null)
    setCongressOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const panel = menuPanelRef.current
    if (!panel) return
    const menuButton = menuButtonRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.showModal()
    panel.querySelector<HTMLButtonElement>('button[aria-label="Închide meniul"]')?.focus()
    const keepFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const items = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')].filter(item => item.getClientRects().length)
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    panel.addEventListener('keydown', keepFocus)
    const desktop = window.matchMedia('(min-width: 1141px)')
    const closeOnDesktop = () => { if (desktop.matches) { setOpenPath(null); setCongressOpen(false) } }
    desktop.addEventListener('change', closeOnDesktop)
    return () => {
      panel.removeEventListener('keydown', keepFocus)
      panel.close()
      menuButton?.focus({ preventScroll: true })
      document.body.style.overflow = previousOverflow
      desktop.removeEventListener('change', closeOnDesktop)
    }
  }, [open])

  return (
    <header className={styles.header}>
      <a href="#site-main" className={styles.skipLink}>Sari la conținut</a>
      <div className={styles.headerInner}>
        <Link href="/" aria-label="ASMM — Acasă" className={styles.logo}>
          <Image src="/icons/asmm.png" alt="Asociația Studenților în Medicină Militară" width={268} height={70} priority />
        </Link>

        <nav aria-label="Navigație principală" className={styles.desktopNav}>
          {primaryLinks.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={isPrimaryActive(href) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>

        {/* The container keeps its width while the session is unknown, so nothing shifts when it resolves. */}
        <div className={styles.authControls}>
          {signedIn === false ? <>
            <Link href="/auth/login" prefetch={false} className={styles.signInLink}>Conectare</Link>
            <Link href="/auth/signup" prefetch={false} className={styles.signUpLink}>Creează cont</Link>
          </> : signedIn === true ?
            <Link href="/dashboard" prefetch={false} className={styles.accountLink} aria-label="Contul meu">
              <FaUser aria-hidden="true" />
              <span>Contul meu</span>
            </Link>
          : null}
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          aria-expanded={open}
          aria-controls="association-menu"
          aria-label={open ? 'Închide meniul' : 'Deschide meniul'}
          className={styles.menuButton}
          onClick={() => open ? closeMenu() : setOpenPath(pathname)}
        >
          {open ? <FaTimes aria-hidden="true" /> : <FaBars aria-hidden="true" />}
        </button>
      </div>

      {inCongress && (
        <nav ref={congressNavRef} className={styles.congressNav} aria-label="Navigație congres">
          {congressLinks.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={isCongressActive(href) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      )}

      {open && <dialog ref={menuPanelRef} id="association-menu" className={styles.mobilePanel} aria-label="Navigație mobilă" onCancel={closeMenu} onClick={event => { if (event.target === event.currentTarget) closeMenu() }}>
        <div className={styles.mobileHeader}>
          <Link href="/" aria-label="ASMM — Acasă" className={styles.mobileLogo} onClick={closeMenu}><Image src="/icons/asmm.png" alt="" width={210} height={55} /></Link>
          <button type="button" aria-label="Închide meniul" className={styles.closeButton} onClick={closeMenu}><FaTimes aria-hidden="true" /></button>
        </div>
        <div className={styles.mobileScroll}>
          <nav aria-label="Navigație principală mobilă" className={styles.mobileNav}>
            {primaryLinks.filter(link => !['/proiecte', '/congres'].includes(link.href)).map(({ href, label }) => <Link key={href} href={href} aria-current={isPrimaryActive(href) ? 'page' : undefined} onClick={closeMenu}>{label}</Link>)}
          </nav>
          <section className={styles.mobileProjects} aria-labelledby="mobile-projects-title">
            <div className={styles.mobileSectionHeading}><h2 id="mobile-projects-title">Proiectele noastre</h2><Link href="/proiecte" onClick={closeMenu}>Vezi toate <FaArrowRight aria-hidden="true" /></Link></div>
            <nav aria-label="Proiecte ASMM" className={styles.mobileProjectLinks}>
              {projectLinks.map(project => <Link key={project.href} href={project.href} aria-current={pathname === project.href ? 'page' : undefined} onClick={closeMenu}><Image src={project.image} alt="" width={54} height={54} sizes="54px" /><span>{project.label}</span>{project.badge && <em>{project.badge}</em>}<FaArrowRight aria-hidden="true" /></Link>)}
            </nav>
          </section>
          <div className={styles.mobileCongressGroup}>
            <button type="button" className={styles.mobileCongressToggle} aria-expanded={congressOpen} aria-controls="mobile-congress-links" data-active={inCongress || undefined} onClick={() => setCongressOpen(current => !current)}><span>Congresul MIMESISS</span><FaChevronDown aria-hidden="true" /></button>
            {congressOpen && <nav id="mobile-congress-links" className={styles.mobileCongressLinks} aria-label="Navigație congres mobilă">{congressLinks.map(({ href, label }) => <Link key={href} href={href} aria-current={isCongressActive(href) ? 'page' : undefined} onClick={closeMenu}>{label}</Link>)}</nav>}
          </div>
          <nav className={styles.mobileShortcuts} aria-label="Acces rapid"><Link href="/congres/workshops" onClick={closeMenu}>Ateliere <FaArrowRight aria-hidden="true" /></Link><Link href="/congres/gallery" onClick={closeMenu}>Galerie foto <FaArrowRight aria-hidden="true" /></Link></nav>
        </div>
        <div className={styles.mobileAuth}>
          {signedIn === false ? <><Link href="/auth/login" prefetch={false} onClick={closeMenu}>Conectare</Link><Link href="/auth/signup" prefetch={false} className={styles.mobileSignUp} onClick={closeMenu}>Creează cont</Link></> : signedIn === true ? <Link href="/dashboard" prefetch={false} className={styles.mobileAccountLink} onClick={closeMenu}><FaUser aria-hidden="true" />Contul meu</Link> : null}
        </div>
      </dialog>}
    </header>
  )
}
