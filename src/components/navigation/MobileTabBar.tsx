'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { IconType } from 'react-icons'
import { FaCalendarAlt, FaHome, FaQrcode, FaTicketAlt, FaUser } from 'react-icons/fa'
import { readStaffHint, STAFF_HINT_EVENT } from '@/lib/staff-hint'
import styles from './MobileTabBar.module.css'

interface Tab {
  href: string
  label: string
  icon: IconType
  isActive: (path: string) => boolean
  featured?: boolean
}

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

const HOME: Tab = { href: '/', label: 'Acasă', icon: FaHome, isActive: path => path === '/' || under(path, '/despre') || under(path, '/contact') }
const EVENTS: Tab = { href: '/proiecte', label: 'Evenimente', icon: FaCalendarAlt, isActive: path => under(path, '/proiecte') || under(path, '/congres') }
const TICKET: Tab = { href: '/dashboard/tickets', label: 'Bilet', icon: FaTicketAlt, isActive: path => under(path, '/dashboard/tickets') || under(path, '/payment'), featured: true }
const SCAN: Tab = { href: '/dashboard/moderator/scan', label: 'Scanează', icon: FaQrcode, isActive: path => under(path, '/dashboard/moderator') }
const ACCOUNT: Tab = {
  href: '/dashboard',
  label: 'Cont',
  icon: FaUser,
  isActive: path => (under(path, '/dashboard') && !under(path, '/dashboard/tickets') && !under(path, '/dashboard/moderator')) || under(path, '/admin'),
}

// Full-screen flows own the whole viewport and bring their own actions.
const HIDDEN_ON = ['/auth', '/sign-in', '/sign-up', '/payment', '/dashboard/moderator/scan', '/preview']

export function tabsFor(isStaff: boolean): Tab[] {
  return isStaff ? [HOME, EVENTS, TICKET, SCAN, ACCOUNT] : [HOME, EVENTS, TICKET, ACCOUNT]
}

export function isTabBarHidden(path: string) {
  return HIDDEN_ON.some(prefix => under(path, prefix))
}

export default function MobileTabBar() {
  const pathname = usePathname()
  const [isStaff, setIsStaff] = useState(false)

  useEffect(() => {
    const sync = () => setIsStaff(readStaffHint())
    sync()
    window.addEventListener(STAFF_HINT_EVENT, sync)
    return () => window.removeEventListener(STAFF_HINT_EVENT, sync)
  }, [])

  if (isTabBarHidden(pathname)) return null

  return (
    <nav className={styles.bar} aria-label="Navigație rapidă" data-tabbar="">
      <ul className={styles.list} data-count={isStaff ? 5 : 4}>
        {tabsFor(isStaff).map(tab => {
          const active = tab.isActive(pathname)
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                prefetch={false}
                aria-current={active ? 'page' : undefined}
                className={`${styles.tab} ${tab.featured ? styles.featured : ''}`}
              >
                <span className={styles.icon} aria-hidden="true"><tab.icon /></span>
                <span className={styles.label}>{tab.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
