import { currentUser } from '@clerk/nextjs/server'
import { FaCalendarAlt, FaUsers, FaCog, FaCalendarCheck, FaQrcode, FaTicketAlt } from 'react-icons/fa'
import Link from 'next/link'
import { syncUserWithDatabase } from '@/lib/auth'
import SimpleUserQRCode from '@/components/SimpleUserQRCode'
import { getAppSettings } from '@/lib/settings'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, Payment, Registration } from '@/models'
import PageIntro from '@/components/ui/PageIntro'
import ProfilePurchaseReminder from '@/components/ProfilePurchaseReminder'
import { missingPurchaseDetails } from '@/lib/registration-profile'
import { roleLabel, userTypeLabel } from '@/lib/dashboard-display'
import { PATH_CHOICE_HREF, PATH_HREF } from '@/lib/path-project'

/**
 * The personal QR opens the staff attendance page, which lists only
 * registrations, so it is generated only for someone with a registration.
 * Entry with a ticket is validated against the ticket's own QR instead.
 */
async function attendanceStatus(clerkId: string): Promise<'registered' | 'ticket' | 'none'> {
  const [registration, liveTicket, payment] = await Promise.all([
    Registration.exists({ userId: clerkId }),
    IssuedTicket.exists({ clerkId, status: { $ne: 'cancelled' } }),
    Payment.exists({ clerkId, status: 'completed' }),
  ])
  if (registration) return 'registered'
  return liveTicket || payment ? 'ticket' : 'none'
}

export default async function DashboardPage() {
  const clerkUser = await currentUser()

  if (!clerkUser) return null

  // Sync user with database
  const user = await syncUserWithDatabase(clerkUser)
  const appSettings = await getAppSettings()
  const isBallMode = appSettings?.eventMode === 'ball'

  await connectDB()
  const attendance = await attendanceStatus(user.clerkId)

  return (
    <div className="space-y-6">
      <PageIntro
        eyebrow="Spațiul personal"
        title={<>Bine ai venit, {clerkUser.firstName && clerkUser.lastName ? `${clerkUser.firstName} ${clerkUser.lastName}` : clerkUser.emailAddresses?.[0]?.emailAddress}!</>}
        description="De aici îți gestionezi profilul, înscrierile și biletele pentru evenimentele ASMM."
      />

      {appSettings?.paymentsEnabled && <ProfilePurchaseReminder missing={missingPurchaseDetails(user)} />}

      {/* User QR Code Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          {attendance === 'registered' ? (
            <SimpleUserQRCode
              userId={clerkUser.id}
              userName={clerkUser.firstName && clerkUser.lastName ? `${clerkUser.firstName} ${clerkUser.lastName}` : undefined}
            />
          ) : attendance === 'ticket' ? (
            <div className="mimesiss-card flex flex-col items-center gap-3 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                <FaTicketAlt className="h-5 w-5 text-accent" />
              </div>
              <h3 className="text-lg font-semibold text-foreground">La intrare arăți biletul</h3>
              <p className="max-w-md text-sm text-muted-foreground">
                Intrarea se validează cu codul QR al biletului, din Biletele mele.
                Codul personal de prezență apare aici după ce te înscrii la un workshop sau la o conferință.
              </p>
              <Link href="/dashboard/tickets" className="mimesiss-btn-primary mt-2 inline-flex items-center gap-2">
                <FaTicketAlt className="h-4 w-4" />
                Biletele mele
              </Link>
            </div>
          ) : (
            <div className="mimesiss-card flex flex-col items-center gap-3 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                <FaQrcode className="h-5 w-5 text-accent" />
              </div>
              <h3 className="text-lg font-semibold text-foreground">Încă nu ai un cod QR</h3>
              <p className="max-w-md text-sm text-muted-foreground">
                Codul tău QR de prezență apare aici după ce te înscrii la un workshop sau la o conferință.
                Până atunci nu generăm niciun cod pentru contul tău.
              </p>
              {appSettings?.paymentsEnabled && (
                <Link href="/payment" className="mimesiss-btn-primary mt-2 inline-flex items-center gap-2">
                  <FaTicketAlt className="h-4 w-4" />
                  Cumpără bilet
                </Link>
              )}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <div className="mimesiss-card p-4">
            <h4 className="font-semibold text-foreground mb-2">Cum funcționează?</h4>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• La intrarea la eveniment arăți codul QR al biletului, din Biletele mele</li>
              <li>• Codul personal de aici confirmă prezența la workshopuri</li>
              <li>• Apare după ce te înscrii la un workshop sau la o conferință</li>
            </ul>
          </div>
          <div className="mimesiss-card p-4">
            <h4 className="font-semibold text-foreground mb-2">Informații Profil</h4>
            <div className="text-sm space-y-2">
              <div>
                <span className="text-muted-foreground">Tip utilizator:</span>
                {userTypeLabel(user.userType) ? (
                  <span className="ml-2 font-medium text-foreground">{userTypeLabel(user.userType)}</span>
                ) : (
                  <Link href="/dashboard/profile" className="ml-2 font-medium text-accent underline-offset-4 hover:underline">
                    Necompletat
                  </Link>
                )}
              </div>
              <div>
                <span className="text-muted-foreground">Rol:</span>
                <span className="ml-2 font-medium text-foreground">
                  {roleLabel(user.role)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-card shadow border border-border rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <h3 className="text-lg leading-6 font-medium text-foreground">
            Acțiuni rapide
          </h3>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Link href="/dashboard/tickets" className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-primary-foreground bg-primary hover:bg-primary/90">
              <FaTicketAlt className="mr-2 h-4 w-4" />
              Biletele mele
            </Link>
            {!isBallMode && (
              <Link href={appSettings?.globalRegistrationEnabled ? PATH_CHOICE_HREF : PATH_HREF}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-primary-foreground bg-primary hover:bg-primary/90"
              >
                <FaCalendarAlt className="mr-2 h-4 w-4" />
                 Workshop-uri
              </Link>
            )}
            {!isBallMode && (
              <Link href="/dashboard/registrations" className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-primary-foreground bg-primary hover:bg-primary/90">
                <FaCalendarCheck className="mr-2 h-4 w-4" />
                Înregistrările mele
              </Link>
            )}
            <Link
              href="/dashboard/profile"
              className="inline-flex items-center px-4 py-2 border border-input text-sm font-medium rounded-md text-foreground bg-background hover:bg-accent hover:text-accent-foreground"
            >
              <FaCog className="mr-2 h-4 w-4" />
              Editează profilul
            </Link>
            {user.role === 'admin' && (
              <Link
                href="/admin"
                className="inline-flex items-center px-4 py-2 border border-accent/50 text-sm font-medium rounded-md text-primary-foreground bg-primary hover:bg-primary/90"
              >
                <FaUsers className="mr-2 h-4 w-4" />
                Panou Admin
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
