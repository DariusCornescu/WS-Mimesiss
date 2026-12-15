import AssociationHeader from '@/components/asociatie/AssociationHeader'
import { getAppSettings } from '@/lib/settings'
import { TICKETS_HREF } from '@/lib/event-actions'

export default async function Header() {
  // Deduplicated with the root layout's read, so this costs no extra query.
  const settings = await getAppSettings()
  return <AssociationHeader ticketHref={settings.paymentsEnabled ? TICKETS_HREF : undefined} />
}
