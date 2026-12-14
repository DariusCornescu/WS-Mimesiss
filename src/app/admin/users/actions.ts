'use server'

import { currentUser } from '@clerk/nextjs/server'
import { clerkClient } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import mongoose from 'mongoose'
import connectDB from '@/lib/mongodb'
import { User, Registration, Workshop, IssuedTicket } from '@/models'
import { AuthError, requireRole } from '@/lib/auth'
import { redirect } from 'next/navigation'
import type { UserRole, UserType, User as UserInterface } from '@/types/models'
import { parseWith, userRoleInput } from '@/lib/validation'

// Server action errors are masked in production builds, so expected failures
// are returned as values the admin UI can show instead of being thrown.
export type UserActionResult = { success: true; message: string } | { success: false; error: string }

export type UserDeletionImpact =
  | { success: true; activeTickets: number; registrations: number }
  | { success: false; error: string }

// Type definitions for update operations
interface UserUpdateData {
  role: UserRole
  userType?: UserType
}

interface ClerkMetadataUpdate {
  role: UserRole
  userType?: UserType
  [key: string]: string | null | undefined
}

async function requireAdminId(): Promise<{ adminId: string } | { success: false; error: string }> {
  try {
    const admin = await requireRole('admin')
    return { adminId: admin.clerkId }
  } catch (error) {
    if (error instanceof AuthError) return { success: false, error: error.message }
    throw error
  }
}

function isNotFound(error: unknown): boolean {
  return (error as { status?: number } | null)?.status === 404
}

export async function updateUserRole(formData: FormData): Promise<UserActionResult> {
  const auth = await requireAdminId()
  if ('error' in auth) return auth

  // An empty type means "leave it as it is": clearing it would send the user
  // back to profile completion on every page.
  const parsed = parseWith(userRoleInput, {
    userId: formData.get('userId'),
    role: formData.get('role'),
    userType: formData.get('userType') || undefined,
  })
  if (!parsed.ok) return { success: false, error: parsed.error }

  const { userId, userType } = parsed.data
  const newRole = parsed.data.role

  if (userId === auth.adminId) {
    return { success: false, error: 'Nu vă puteți modifica propriile date.' }
  }

  try {
    await connectDB()

    const updateData: UserUpdateData = { role: newRole }
    if (userType) updateData.userType = userType

    // Do not upsert stub records for unknown IDs
    const updatedUser = await User.findOneAndUpdate(
      { clerkId: userId },
      updateData,
      { new: true, upsert: false, runValidators: true }
    )
    if (!updatedUser) {
      return { success: false, error: 'Utilizatorul nu a fost găsit.' }
    }
  } catch (error) {
    console.error('Error updating user:', error)
    return { success: false, error: 'A apărut o eroare la actualizarea datelor utilizatorului.' }
  }

  // Roles live in the database; the auth provider's metadata is only a mirror,
  // so a failure there must not report an error for a change already saved.
  try {
    const client = await clerkClient()
    const metadataUpdate: ClerkMetadataUpdate = { role: newRole }
    if (userType) metadataUpdate.userType = userType
    await client.users.updateUserMetadata(userId, { publicMetadata: metadataUpdate })
  } catch (error) {
    console.error('Error mirroring user metadata to the auth provider:', error)
  }

  const updates = [`rol: ${newRole === 'admin' ? 'Administrator' : newRole === 'moderator' ? 'Moderator' : 'Utilizator'}`]
  if (userType) updates.push(`tip: ${userType}`)

  revalidatePath('/admin/users')
  return {
    success: true,
    message: `Datele utilizatorului au fost actualizate cu succes (${updates.join(', ')}).`,
  }
}

/** What deleting a user would cancel, so the confirmation can say so. */
export async function getUserDeletionImpact(userId: string): Promise<UserDeletionImpact> {
  const auth = await requireAdminId()
  if ('error' in auth) return auth

  const parsed = parseWith(userRoleInput.pick({ userId: true }), { userId })
  if (!parsed.ok) return { success: false, error: parsed.error }

  try {
    await connectDB()
    const [activeTickets, registrations] = await Promise.all([
      IssuedTicket.countDocuments({ clerkId: parsed.data.userId, status: 'active' }),
      Registration.countDocuments({ userId: parsed.data.userId }),
    ])
    return { success: true, activeTickets, registrations }
  } catch (error) {
    console.error('Error counting user data before delete:', error)
    return { success: false, error: 'Nu am putut verifica biletele și înscrierile utilizatorului.' }
  }
}

export async function deleteUser(formData: FormData): Promise<UserActionResult> {
  const auth = await requireAdminId()
  if ('error' in auth) return auth

  const parsed = parseWith(userRoleInput.pick({ userId: true }), {
    userId: formData.get('userId'),
  })
  if (!parsed.ok) return { success: false, error: parsed.error }

  const { userId } = parsed.data

  if (userId === auth.adminId) {
    return { success: false, error: 'Nu vă puteți șterge propriul cont.' }
  }

  try {
    await connectDB()
    const userToDelete = await User.findOne({ clerkId: userId })
    if (!userToDelete) {
      return { success: false, error: 'Utilizatorul nu a fost găsit.' }
    }
    if (userToDelete.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' })
      if (adminCount <= 1) {
        return { success: false, error: 'Nu puteți șterge ultimul administrator din sistem.' }
      }
    }
  } catch (error) {
    console.error('Error loading user before delete:', error)
    return { success: false, error: 'A apărut o eroare la ștergerea utilizatorului.' }
  }

  // Delete the login first: if that fails, nothing else has been touched and
  // the user keeps their tickets and registrations. A login that is already
  // gone counts as deleted, so a retry after a partial failure can finish.
  try {
    const client = await clerkClient()
    await client.users.deleteUser(userId)
  } catch (error) {
    if (!isNotFound(error)) {
      console.error('Error deleting user from the auth provider:', error)
      return {
        success: false,
        error: 'Contul nu a putut fi șters din sistemul de autentificare. Biletele și înscrierile utilizatorului au rămas neschimbate. Încearcă din nou.',
      }
    }
  }

  try {
    // Remove registrations one by one and release a seat only for a
    // registration actually removed, so a retry never releases a seat twice.
    const registrations = await Registration.find({ userId }).select('_id workshopId').lean()
    for (const reg of registrations) {
      const removed = await Registration.findOneAndDelete({ _id: reg._id })
      if (removed && reg.workshopId && mongoose.isValidObjectId(reg.workshopId)) {
        await Workshop.updateOne(
          { _id: reg.workshopId, currentParticipants: { $gt: 0 } },
          { $inc: { currentParticipants: -1 } }
        )
      }
    }

    await IssuedTicket.updateMany(
      { clerkId: userId, status: 'active' },
      { $set: { status: 'cancelled' } }
    )

    await User.findOneAndDelete({ clerkId: userId })
  } catch (error) {
    console.error('Error cleaning up deleted user data:', error)
    return {
      success: false,
      error: 'Contul a fost șters, dar curățarea datelor nu s-a încheiat. Încearcă din nou ștergerea pentru a o finaliza.',
    }
  }

  revalidatePath('/admin/users')
  return {
    success: true,
    message: 'Utilizatorul a fost șters cu succes din sistemul de autentificare și baza de date.',
  }
}

export async function revokeAllModerators(): Promise<{ count: number }> {
  const clerkUser = await currentUser()
  if (!clerkUser) {
    redirect('/auth/login')
  }

  await requireRole('admin')
  await connectDB()

  const result = await User.updateMany(
    { role: 'moderator' },
    { $set: { role: 'user' } }
  )

  revalidatePath('/admin/users')
  return { count: result.modifiedCount ?? 0 }
}

export async function fetchAllUsers() {
  // Check if current user is admin
  const clerkUser = await currentUser()
  if (!clerkUser) {
    redirect('/auth/login')
  }

  await requireRole('admin')

  await connectDB()

  // Use lean() for better performance and select only needed fields
  const users = await User
    .find({})
    .select('clerkId firstName lastName email role userType createdAt updatedAt')
    .lean()

  const usersJSON = JSON.parse(JSON.stringify(users)) as UserInterface[];

  return usersJSON;
}
