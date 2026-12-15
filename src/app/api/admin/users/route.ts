import { NextResponse } from 'next/server'
import { requireRole, toAuthResponse } from '@/lib/auth'
import { listUsersForAdmin } from '@/lib/admin-users'

export async function GET() {
  try {
    await requireRole('admin')

    // Same database projection as the initial page render: no cap on the
    // number of accounts, names as stored, and no guessed account type.
    const users = await listUsersForAdmin()

    return NextResponse.json(users)
  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) {
      return authResponse
    }

    console.error('Error fetching users:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
