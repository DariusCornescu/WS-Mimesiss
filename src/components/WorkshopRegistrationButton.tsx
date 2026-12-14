'use client'

import type { Workshop } from '@/types/models'
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { FaCheckCircle } from 'react-icons/fa'
import { useToast } from '@/components/ui/ToastProvider'
import { registerForWorkshop } from '@/app/congres/workshops/actions'
import { useMongoUser } from '@/hooks/useMongoUser'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { useNow } from '@/components/ui/Countdown'
import Link from 'next/link'
import { completeProfileUrl, loginUrl } from '@/lib/return-to'

interface WorkshopRegistrationButtonProps {
  workshop: Workshop
  onRegistrationChange?: () => Promise<void>
  onOptimisticUpdate?: (workshopId: string, isRegistered: boolean) => void
  isRegistered: boolean
  /** Server time in epoch seconds, used until the browser clock is known. */
  renderedAt: number
  /** The viewer holds a paid ticket with workshop access. */
  holdsTicket: boolean
  /** The workshop is no longer published: registered users only see their status. */
  readOnly?: boolean
}

type Notice = { code: 'ticket_required' | 'user_limit'; message: string }

// Simple CSS spinner component
function Spinner() {
  return (
    <div className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-solid border-current border-r-transparent motion-reduce:animate-[spin_1.5s_linear_infinite]" />
  )
}

function RegisteredBadge() {
  return (
    <p className="flex items-center justify-center gap-2 rounded-md border border-secondary/30 bg-secondary/10 px-4 py-2 text-sm font-medium text-secondary" role="status">
      <FaCheckCircle aria-hidden="true" />
      Ești înscris la această activitate
    </p>
  )
}

const closedClass = 'w-full text-center py-2 px-4 bg-muted text-muted-foreground rounded-md border border-border'
const buyLinkClass = 'font-semibold text-accent underline underline-offset-4 hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm'

export function WorkshopRegistrationButton({
  workshop,
  onRegistrationChange,
  onOptimisticUpdate,
  isRegistered,
  renderedAt,
  holdsTicket,
  readOnly = false,
}: WorkshopRegistrationButtonProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { user: mongoUser, isLoading: isLoadingUser, error, profileMissing } = useMongoUser()
  const { globalRegistrationEnabled, allowCancelRegistration, registrationStartTime, registrationDeadline } = useAppSettings()
  const [isPending, startTransition] = useTransition()
  const [notice, setNotice] = useState<Notice | null>(null)
  const { showToast } = useToast()

  // The clock ticks every second, so the button changes state exactly when
  // registration opens or closes, without a reload.
  const now = (useNow() ?? renderedAt) * 1000
  const startTimestamp = registrationStartTime ? new Date(registrationStartTime).getTime() : null
  const deadlineTimestamp = registrationDeadline ? new Date(registrationDeadline).getTime() : null

  // Before start time affects ALL workshop types (workshops AND conferences)
  const isBeforeStart = startTimestamp !== null && now < startTimestamp

  // Deadline only affects workshops, NOT conferences
  const isWorkshop = workshop.wsType === 'workshop'
  const isAfterDeadline = isWorkshop && deadlineTimestamp !== null && now > deadlineTimestamp

  // Pick up fresh seat counts once the window opens or closes.
  const phase = isBeforeStart ? 'before-start' : isAfterDeadline ? 'closed' : 'open'
  const lastPhase = useRef(phase)
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    router.refresh()
  }, [phase, router])

  // Show loading state while user data is loading
  if (isLoadingUser) {
    return (
      <div className="w-full text-center py-2 px-4 bg-muted text-muted-foreground rounded-md border border-border">
        <Spinner /> Se încarcă...
      </div>
    )
  }

  // Signed in but onboarding unfinished: send them to finish it, then back here
  if (profileMissing) {
    return (
      <Link href={completeProfileUrl(pathname)} className="w-full font-medium py-2 px-4 rounded-md transition duration-200 flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground">
        Completează-ți profilul pentru a te înregistra
      </Link>
    )
  }

  // Show error state if user data failed to load
  if (error) {
    return (
      <div className="w-full text-center py-2 px-4 bg-destructive/10 text-destructive rounded-md border border-destructive/30">
        Eroare la încărcarea datelor utilizatorului
      </div>
    )
  }

  // If no user is logged in, show a link to register or login
  if (!mongoUser) {
    return (
      <Link href={loginUrl(pathname)} className="w-full font-medium py-2 px-4 rounded-md transition duration-200 flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground">
        Autentifică-te pentru a te înregistra
      </Link>
    )
  }

  // Check if workshop is full (conferences have unlimited capacity)
  const isConference = workshop.wsType === 'conferinta'
  const isFull = !isConference && workshop.currentParticipants >= workshop.maxParticipants

  // A registered participant always sees their place, whatever else applies.
  const withStatus = (control: ReactNode) => (
    <div className="w-full space-y-3">
      {isRegistered && <RegisteredBadge />}
      {control}
    </div>
  )

  if (readOnly) {
    return withStatus(<div className={closedClass}>Înscrierile pentru această activitate sunt închise</div>)
  }

  // Global registration toggle (affects all workshop types)
  if (!globalRegistrationEnabled) {
    return withStatus(<div className={closedClass}>Înregistrările sunt închise</div>)
  }

  // Show "registrations closed" if before start time (affects ALL types, even if already registered)
  if (isBeforeStart) {
    return withStatus(<div className={closedClass}>Înregistrările sunt închise</div>)
  }

  // Show closed message if deadline has passed (ONLY for workshops, affects everyone)
  if (isAfterDeadline) {
    return withStatus(
      <div className="w-full text-center py-2 px-4 bg-destructive/10 text-destructive rounded-md border border-destructive/30">
        Înregistrările la workshop-uri s-au încheiat
      </div>,
    )
  }

  // Registered and cancelling is switched off: the badge is all there is.
  if (isRegistered && !allowCancelRegistration) {
    return withStatus(null)
  }

  // Workshops need a ticket with workshop access; send the user to buy one.
  if (!isRegistered && isWorkshop && !holdsTicket) {
    return (
      <div className="w-full space-y-2 text-center">
        <div className={closedClass} aria-disabled="true">Ai nevoie de un bilet cu acces la workshopuri</div>
        <Link href="/payment" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground transition duration-200 hover:bg-primary/90">
          Cumpără bilet pentru a te înscrie
        </Link>
      </div>
    )
  }

  async function handleRegistration(formData: FormData) {
    const action = formData.get('action') as string
    const willBeRegistered = action === 'register'
    const workshopId = String(workshop.id || workshop._id || '')
    setNotice(null)

    // Optimistic update for instant visual feedback
    if (onOptimisticUpdate) {
      onOptimisticUpdate(workshopId, willBeRegistered)
    }

    startTransition(async () => {
      try {
        const result = await registerForWorkshop(formData)

        if (!result.success) {
          // Revert optimistic update on error
          if (onOptimisticUpdate) {
            onOptimisticUpdate(workshopId, !willBeRegistered)
          }
          const message = result.error || 'A apărut o eroare. Te rugăm încearcă din nou.'
          // A missing ticket or a full quota needs a purchase: keep the
          // message on screen with a link instead of a passing toast.
          if (result.code) setNotice({ code: result.code, message })
          else showToast(message, 'error')
          return
        }

        // Show success message for immediate feedback
        if (isRegistered) {
          showToast('Te-ai dezînscris cu succes de la workshop', 'info')
        } else {
          showToast('Te-ai înscris cu succes la workshop!', 'success')
        }

        if (onRegistrationChange) {
          await onRegistrationChange()
        }
        router.refresh()

      } catch (error) {
        // Revert optimistic update on error
        if (onOptimisticUpdate) {
          onOptimisticUpdate(workshopId, !willBeRegistered)
        }

        // Handle specific error messages from the server
        const errorMessage = error instanceof Error ? error.message : 'A apărut o eroare. Te rugăm încearcă din nou.'
        showToast(errorMessage, 'error')
        console.error('Registration error:', error)
      }
    })
  }

  return withStatus(
    <>
      <form action={handleRegistration}>
        <input type="hidden" name="workshopId" value={workshop._id?.toString()} />
        <input
          type="hidden"
          name="action"
          value={isRegistered ? 'cancel' : 'register'}
        />
        <button
          type="submit"
          disabled={isPending || (isFull && !isRegistered)}
          className={`w-full font-medium py-2 px-4 rounded-md transition duration-200 flex items-center justify-center gap-2 ${isPending ? 'bg-muted text-muted-foreground border border-border cursor-wait' :
              isFull && !isRegistered
                ? 'bg-muted text-muted-foreground border border-border cursor-not-allowed'
                : isRegistered
                  ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground'
                  : 'bg-primary hover:bg-primary/90 text-primary-foreground'
            }`}
        >
          {isPending && <Spinner />}
          {isPending ? 'Se procesează...' :
            isFull && !isRegistered
              ? 'Workshop complet'
              : isRegistered
                ? 'Anulează înregistrarea'
                : 'Înregistrează-te acum'
          }
        </button>
      </form>
      {notice && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-foreground" role="alert">
          {notice.message}{' '}
          <Link href="/payment" className={buyLinkClass}>
            {notice.code === 'ticket_required' ? 'Cumpără bilet' : 'Vezi biletele disponibile'}
          </Link>
        </p>
      )}
    </>,
  )
}
