import type { Metadata } from 'next'
import CongressInfo from '@/components/asociatie/CongressInfo'
import { getAppSettings } from '@/lib/settings'
import { getActiveEdition } from '@/lib/editions'
import { getAllTickets } from './actions'

export const metadata: Metadata = {
  title: 'Informații despre participare',
  description: 'Cum te înscrii la congresul MIMESISS: tipurile de participare, taxele și pașii de înregistrare.',
}

export default async function Page() {
  const [settings, edition, allTickets] = await Promise.all([getAppSettings(), getActiveEdition(), getAllTickets()])
  const tickets = allTickets.filter(ticket => ticket.enabled !== false)
  // Payments may be on for another project (PATH, the ball); congress tickets sell only during an active edition.
  return <CongressInfo salesOpen={settings.paymentsEnabled && edition !== null} editionTitle={edition?.title} activeTicket={tickets.find(ticket => ticket.type === 'active')} passiveTicket={tickets.find(ticket => ticket.type === 'passive')} />
}
