import type { ReactNode } from 'react'
import DashboardSidebar from './DashboardSidebar'
import type { DashboardNavigationUser } from './DashboardSidebar'
import RememberStaffRole from '@/components/navigation/RememberStaffRole'
import styles from './AccountLayout.module.css'

interface AccountLayoutProps {
  children: ReactNode
  user: DashboardNavigationUser
}

export default function AccountLayout({ children, user }: AccountLayoutProps) {
  return (
    <div className={styles.shell}>
      <a href="#account-content" className={styles.skipLink}>Sari la conținutul contului</a>
      <RememberStaffRole role={user.role} />
      <DashboardSidebar user={user} />
      <div id="account-content" tabIndex={-1} className={styles.content}>
        <div className={styles.contentInner}>{children}</div>
      </div>
    </div>
  )
}
