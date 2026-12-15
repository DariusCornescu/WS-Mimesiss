'use client'

import { useEffect } from 'react'
import { writeStaffHint } from '@/lib/staff-hint'

export default function RememberStaffRole({ role }: { role?: string | null }) {
  const isStaff = role === 'admin' || role === 'moderator'
  useEffect(() => { writeStaffHint(isStaff) }, [isStaff])
  return null
}
