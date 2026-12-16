import MessageStatusButton from '@/components/admin/MessageStatusButton'
import PageIntro from '@/components/ui/PageIntro'
import { requireRoleOrRedirect } from '@/lib/auth'
import { interestLabel } from '@/lib/contact-messages'
import connectDB from '@/lib/mongodb'
import { ContactMessageModel } from '@/models/ContactMessage'

export const metadata = { title: 'Mesaje — Administrare' }

type MessageRow = { _id: unknown; name: string; email: string; interest: string; message: string; status: 'new' | 'handled'; createdAt: Date }

const dateFormat = new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest' })

export default async function MessagesPage() {
  await requireRoleOrRedirect('admin')
  await connectDB()
  const messages = await ContactMessageModel.find().sort({ status: 1, createdAt: -1 }).limit(300).lean() as unknown as MessageRow[]
  const fresh = messages.filter(message => message.status === 'new').length

  return <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
    <PageIntro eyebrow="Administrare ASMM" title="Mesaje" description={`Mesajele trimise din formularul „Alătură-te” de pe pagina Despre noi. ${fresh === 1 ? 'Un mesaj nou.' : `${fresh} mesaje noi.`}`} />
    {messages.length === 0
      ? <p className="rounded-xl border border-border bg-card p-6 text-muted-foreground">Niciun mesaj încă.</p>
      : <ul className="space-y-4">
        {messages.map(message => <li key={String(message._id)} className={`rounded-xl border bg-card p-5 ${message.status === 'new' ? 'border-accent/50' : 'border-border opacity-80'}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">{interestLabel(message.interest)}{message.status === 'new' ? ' · Nou' : ''}</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">{message.name}</h2>
              <a href={`mailto:${message.email}`} className="break-all text-sm text-foreground underline underline-offset-4">{message.email}</a>
              <p className="mt-1 text-xs text-muted-foreground">{dateFormat.format(new Date(message.createdAt))}</p>
            </div>
            <MessageStatusButton id={String(message._id)} status={message.status} />
          </div>
          <p className="mt-4 whitespace-pre-line break-words leading-relaxed text-foreground">{message.message}</p>
        </li>)}
      </ul>}
  </div>
}
