import { Registration, User } from '@/models'
import type { User as UserType, UserWithAttendance } from '@/types/models'

/**
 * Registered participants of many workshops, grouped by workshop id, in two
 * queries whatever the number of workshops. Callers must authorize the admin
 * and `await connectDB()` first.
 */
export async function registrationsByWorkshop(workshopIds: string[]): Promise<Map<string, UserWithAttendance[]>> {
  const grouped = new Map<string, UserWithAttendance[]>(workshopIds.map(id => [id, []]))
  if (workshopIds.length === 0) return grouped

  const registrations = await Registration.find({ workshopId: { $in: workshopIds } })
    .select('userId workshopId attendance')
    .lean()
  if (registrations.length === 0) return grouped

  const users = await User.find({ clerkId: { $in: [...new Set(registrations.map(reg => reg.userId))] } })
    .lean<UserType[]>()
  const userById = new Map(users.map(user => [user.clerkId, user]))

  for (const registration of registrations) {
    const user = userById.get(registration.userId)
    const list = grouped.get(String(registration.workshopId))
    if (!user || !list) continue
    list.push({
      _id: String(user._id),
      clerkId: user.clerkId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      userType: user.userType,
      attendance: registration.attendance || { confirmed: false },
    })
  }

  return grouped
}
