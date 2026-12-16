import connectDB from '@/lib/mongodb'
import { contactMessageSchema, fieldErrors } from '@/lib/contact-messages'
import { limitRequests, readSmallJson, requireSameOrigin, requestErrorResponse } from '@/lib/request-security'
import { ContactMessageModel } from '@/models/ContactMessage'

export const runtime = 'nodejs'

function clientAddress(request: Request) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
}

/** Public: the join form on /despre. Messages are read in /admin/mesaje. */
export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    await limitRequests(clientAddress(request), 'contact-message', 3, 600)
    const parsed = contactMessageSchema.safeParse(await readSmallJson(request))
    if (!parsed.success) return Response.json({ error: 'Verifică câmpurile marcate.', fields: fieldErrors(parsed.error) }, { status: 400 })
    const { website, ...message } = parsed.data
    // A filled honeypot is a bot: answer as if it worked and store nothing.
    if (website) return Response.json({ success: true }, { status: 201 })
    await connectDB()
    await ContactMessageModel.create(message)
    return Response.json({ success: true }, { status: 201 })
  } catch (error) {
    const handled = requestErrorResponse(error)
    if (handled) return handled
    console.error('Contact message failed', error)
    return Response.json({ error: 'Mesajul nu a putut fi trimis. Încearcă din nou sau scrie-ne la office.asmm@gmail.com.' }, { status: 500 })
  }
}
