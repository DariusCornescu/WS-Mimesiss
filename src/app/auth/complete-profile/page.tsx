import { currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import connectDB from '@/lib/mongodb'
import { User } from '@/models'
import type { User as UserRecord } from '@/types/models'
import CompleteProfileForm from '@/components/auth/CompleteProfileForm'
import { isUserType, registrationProfile } from '@/lib/registration-profile'
import { loginUrl, RETURN_PARAM, safeReturnPath } from '@/lib/return-to'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function CompleteProfilePage({ searchParams }: { searchParams: SearchParams }) {
  const returnTo = safeReturnPath((await searchParams)[RETURN_PARAM])
  const user = await currentUser()
  if (!user) redirect(loginUrl(returnTo))
  await connectDB()
  const existing = await User.findOne({ clerkId: user.id }).lean() as UserRecord | null
  const userType = existing?.userType
  if (registrationProfile(existing)) redirect(returnTo ?? '/dashboard')
  return <CompleteProfileForm returnTo={returnTo} firstName={user.firstName || existing?.firstName || ''} lastName={user.lastName || existing?.lastName || ''} userType={isUserType(userType) ? userType : ''} />
}
