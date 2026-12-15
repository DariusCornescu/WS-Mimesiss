'use client'

import type { Workshop } from '@/types/models'
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react'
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
    <p className="flex items-center justify-center gap-2 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-medium text-foreground" role="status">
      <FaCheckCircle className="text-success" aria-hidden="true" />
      Ești înscris la această activitate
    </p>
  )
}

const closedClass = 'w-full rounded-lg border border-border bg-muted px-4 py-3 text-center text-sm text-muted-foreground'
const ctaClass = 'btn-primary w-full'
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
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const cancelTrigger = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const confirmId = useId()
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

  // Focus follows the confirm step: in to the safe choice, back to the trigger.
  useEffect(() => {
    if (confirmingCancel) keepButton.current?.focus()
    else if (returnFocus.current) cancelTrigger.current?.focus()
    returnFocus.current = false
  }, [confirmingCancel])

  // A finished cancellation (or a new registration) starts from a clean step.
  const [registeredBefore, setRegisteredBefore] = useState(isRegistered)
  if (registeredBefore !== isRegistered) {
    setRegisteredBefore(isRegistered)
    setConfirmingCancel(false)
  }

  function closeConfirm() {
    returnFocus.current = true
    setConfirmingCancel(false)
  }

  // Show loading state while user data is loading
  if (isLoadingUser) {
    return (
      <div className={`${closedClass} flex items-center justify-center gap-2`} role="status">
        <Spinner /> Se încarcă...
      </div>
    )
  }

  // Signed in but onboarding unfinished: send them to finish it, then back here
  if (profileMissing) {
    return (
      <Link href={completeProfileUrl(pathname)} className={ctaClass}>
        Completează-ți profilul pentru a te înregistra
      </Link>
    )
  }

  // Show error state if user data failed to load
  if (error) {
    return (
      <div className="w-full rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-center text-sm text-foreground" role="alert">
        Eroare la încărcarea datelor utilizatorului
      </div>
    )
  }

  // If no user is logged in, show a link to register or login
  if (!mongoUser) {
    return (
      <Link href={loginUrl(pathname)} className={ctaClass}>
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
      <div className={closedClass}>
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
        <Link href="/payment" className={ctaClass}>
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

  const submitLabel = isPending ? 'Se procesează...'
    : isFull && !isRegistered ? 'Workshop complet'
      : isRegistered ? 'Da, anulează'
        : 'Înregistrează-te acum'

  const form = (
    <form action={handleRegistration} className={isRegistered ? 'flex-1' : undefined}>
      <input type="hidden" name="workshopId" value={workshop._id?.toString()} />
      <input type="hidden" name="action" value={isRegistered ? 'cancel' : 'register'} />
      <button
        type="submit"
        disabled={isPending || (isFull && !isRegistered)}
        aria-busy={isPending || undefined}
        className={`w-full ${isRegistered ? 'btn-danger' : 'btn-primary'} ${isPending ? 'cursor-wait' : ''}`}
      >
        {isPending && <Spinner />}
        {submitLabel}
      </button>
    </form>
  )

  return withStatus(
    <>
      {isRegistered && !confirmingCancel ? (
        <button ref={cancelTrigger} type="button" className="btn-secondary w-full" onClick={() => setConfirmingCancel(true)}>
          Anulează înregistrarea
        </button>
      ) : isRegistered ? (
        <div role="group" aria-labelledby={confirmId} className="space-y-3" data-state="confirming">
          <p id={confirmId} className="text-sm leading-6 text-foreground">
            Anulezi înscrierea? Locul tău se eliberează pentru alt participant.
          </p>
          <div className="flex gap-2">
            <button ref={keepButton} type="button" className="btn-secondary flex-1" disabled={isPending} onClick={closeConfirm}>
              Păstrează locul
            </button>
            {form}
          </div>
        </div>
      ) : form}
      {notice && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground" role="alert">
          {notice.message}{' '}
          <Link href="/payment" className={buyLinkClass}>
            {notice.code === 'ticket_required' ? 'Cumpără bilet' : 'Vezi biletele disponibile'}
          </Link>
        </p>
      )}
    </>,
  )
}
