import connectDB from '@/lib/mongodb'
import { User } from '@/models'
import type { User as UserInterface } from '@/types/models'

/**
 * The admin user list, read from the database where roles and account types
 * live. The initial page render and every later refresh use this same
 * projection, so a refresh never swaps in different names or a guessed type.
 * Callers must authorize the admin first.
 */
export async function listUsersForAdmin(): Promise<UserInterface[]> {
  await connectDB()
  const users = await User
    .find({})
    .select('clerkId firstName lastName email role userType createdAt updatedAt')
    .lean()
  return JSON.parse(JSON.stringify(users)) as UserInterface[]
}
