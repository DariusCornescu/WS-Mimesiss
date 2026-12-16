import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireRole, toAuthResponse } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { limitRequests, readSmallJson, requireSameOrigin, RequestError, requestErrorResponse } from '@/lib/request-security'
import { ContactMessageModel } from '@/models/ContactMessage'

export const runtime = 'nodejs'

const updateSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i),
  status: z.enum(['new', 'handled']),
}).strict()

/** Marks a join-form message as handled, or back to new. */
export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request)
    const user = await requireRole('admin')
    await limitRequests(user.clerkId, 'message-write', 120, 600)
    const parsed = updateSchema.safeParse(await readSmallJson(request))
    if (!parsed.success) throw new RequestError(400, 'Mesaj invalid.')
    await connectDB()
    const updated = await ContactMessageModel.findByIdAndUpdate(parsed.data.id, { $set: { status: parsed.data.status } }, { new: true })
    if (!updated) throw new RequestError(404, 'Mesajul nu mai există.')
    revalidatePath('/admin/mesaje')
    return Response.json({ success: true })
  } catch (error) {
    const response = toAuthResponse(error) ?? requestErrorResponse(error)
    if (response) return response
    console.error('Message update failed', error)
    return Response.json({ error: 'Mesajul nu a putut fi actualizat.' }, { status: 500 })
  }
}
