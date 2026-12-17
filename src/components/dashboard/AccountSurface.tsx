'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

/** Admin and staff routes wear the workbench palette (.admin-surface in globals.css). */
export function isStaffPath(path: string) {
  return path === '/admin' || path.startsWith('/admin/') || path === '/dashboard/moderator' || path.startsWith('/dashboard/moderator/')
}

export default function AccountSurface({ className, children }: { className: string; children: ReactNode }) {
  const pathname = usePathname()
  return <div className={isStaffPath(pathname) ? `${className} admin-surface` : className}>{children}</div>
}
