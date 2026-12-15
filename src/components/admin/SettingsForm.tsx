'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { AppSettingsPlain } from '@/lib/settings'
import { updateSettings, resetSettings } from '@/app/admin/settings/actions'
import ToggleSwitch from '@/components/ui/ToggleSwitch'
import { formatBucharestLocal } from '@/lib/bucharest-time'

interface SettingsFormProps {
  initialSettings: AppSettingsPlain
  offerTickets: { id: string; title: string; price: number; enabled: boolean }[]
}

// Simple CSS spinner component
function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-solid border-current border-r-transparent motion-reduce:animate-[spin_1.5s_linear_infinite]"
    />
  )
}

// Dates are edited as Romanian wall-clock time, whatever the browser's zone.
const formatDateTimeLocal = formatBucharestLocal

export default function SettingsForm({ initialSettings, offerTickets }: SettingsFormProps) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const router = useRouter()
  // Inputs are uncontrolled (defaultValue); the form is keyed on the stored
  // settings so it remounts with fresh values after a save or a reset.

  async function handleSubmit(formData: FormData) {
    startTransition(async () => {
      try {
        setError('')
        setSuccess('')
        
        const result = await updateSettings(formData)
        if (!result.success) {
          setError(result.error)
          return
        }
        setSuccess('Setările au fost actualizate cu succes!')
        
        // Clear success message after 3 seconds
        setTimeout(() => setSuccess(''), 3000)
        
      } catch (error) {
        console.error('Error updating settings:', error)
        setError(error instanceof Error ? error.message : 'Setările nu au putut fi actualizate.')
      }
    })
  }

  async function handleReset() {
    if (!confirm('Resetați toate setările la valorile implicite?\n\nToate datele de deschidere și închidere (înregistrări, vânzarea biletelor, bal) vor fi șterse, plățile vor fi dezactivate, iar workshop-urile vor fi ascunse publicului.')) {
      return
    }

    startTransition(async () => {
      try {
        setError('')
        setSuccess('')
        
        const result = await resetSettings()
        if (!result.success) {
          setError(result.error)
          return
        }
        setSuccess('Setările au fost resetate la valorile implicite!')

        // Reload the stored values; the keyed form remounts with them.
        router.refresh()
      } catch (error) {
        console.error('Error resetting settings:', error)
        setError(error instanceof Error ? error.message : 'Setările nu au putut fi resetate.')
      }
    })
  }

  return (
    <div className="p-4 sm:p-6">
      {/* onSubmit, not action: a form action resets every field afterwards,
          which would throw away the admin's input when validation fails. */}
      <form
        key={JSON.stringify(initialSettings)}
        onSubmit={(event) => {
          event.preventDefault()
          handleSubmit(new FormData(event.currentTarget))
        }}
        className="space-y-8"
      >
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-accent/40 bg-accent/10 p-4 text-sm text-foreground"
          >
            {success}
          </div>
        )}

        {/* Workshop Settings */}
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-medium text-foreground border-b border-border pb-2">
              Setări Workshop-uri
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Toate datele și orele din această pagină sunt în ora României.
            </p>
          </div>

          <div className="space-y-6">
            <ToggleSwitch
              name="globalRegistrationEnabled"
              label="Permite înregistrarea globală la workshop-uri"
              description="Când este activat, utilizatorii se pot înregistra la workshop-uri. Când este dezactivat, înregistrările sunt blocate global."
              defaultChecked={initialSettings.globalRegistrationEnabled}
            />

            <ToggleSwitch
              name="paymentsEnabled"
              label="Permite plățile pentru workshop-uri"
              description="Când este activat, utilizatorii pot efectua plăți pentru workshop-uri."
              defaultChecked={initialSettings.paymentsEnabled}
            />

            <div>
              <label htmlFor="ticketSalesStartTime" className="block text-sm font-medium text-foreground">
                Deschiderea vânzării biletelor de congres
              </label>
              <div className="mt-1">
                <input
                  type="datetime-local"
                  id="ticketSalesStartTime"
                  name="ticketSalesStartTime"
                  defaultValue={formatDateTimeLocal(initialSettings.ticketSalesStartTime)}
                  className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Cu plățile activate, biletele pot fi cumpărate abia de la această oră. Lăsați gol pentru vânzare imediată.
              </p>
            </div>

            <fieldset className="space-y-4 rounded-lg border border-border p-4">
              <legend className="px-1 text-sm font-medium text-foreground">Ofertă limitată</legend>
              <p className="text-sm text-muted-foreground">
                Între cele două ore se vinde doar biletul ales; celelalte bilete de workshop și suplimentele nu se vând. În afara intervalului, biletul ofertei nu se vinde. Alegeți „Fără ofertă” pentru a o opri.
              </p>
              <div>
                <label htmlFor="offerTicketId" className="block text-sm font-medium text-foreground">Biletul ofertei</label>
                <select id="offerTicketId" name="offerTicketId" defaultValue={initialSettings.offerTicketId ?? ''} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
                  <option value="">Fără ofertă</option>
                  {offerTickets.map(ticket => (
                    <option key={ticket.id} value={ticket.id}>
                      {ticket.title} · {ticket.price} RON{ticket.enabled ? '' : ' (dezactivat)'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="offerStartsAt" className="block text-sm font-medium text-foreground">Începe la</label>
                  <input type="datetime-local" id="offerStartsAt" name="offerStartsAt" defaultValue={formatDateTimeLocal(initialSettings.offerStartsAt)} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
                </div>
                <div>
                  <label htmlFor="offerEndsAt" className="block text-sm font-medium text-foreground">Se termină la</label>
                  <input type="datetime-local" id="offerEndsAt" name="offerEndsAt" defaultValue={formatDateTimeLocal(initialSettings.offerEndsAt)} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm" />
                </div>
              </div>
            </fieldset>

            <ToggleSwitch
              name="workshopVisibleToPublic"
              label="Workshop-uri vizibile publicului"
              description="Când este activat, workshop-urile sunt vizibile publicului."
              defaultChecked={initialSettings.workshopVisibleToPublic}
            />

            <ToggleSwitch
              name="allowCancelRegistration"
              label="Permite anularea înregistrărilor"
              description="Când este activat, utilizatorii pot anula propriile înregistrări la workshop-uri."
              defaultChecked={initialSettings.allowCancelRegistration}
            />

            <div>
              <label htmlFor="registrationStartTime" className="block text-sm font-medium text-foreground">
                Data de începere a înregistrărilor la workshop-uri
              </label>
              <div className="mt-1">
                <input
                  type="datetime-local"
                  id="registrationStartTime"
                  name="registrationStartTime"
                  defaultValue={formatDateTimeLocal(initialSettings.registrationStartTime)}
                  className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Înregistrările la workshop-uri (nu conferințe) vor fi deschise începând cu această dată. Lăsați gol pentru disponibilitate imediată.
              </p>
            </div>

            <div>
              <label htmlFor="registrationDeadline" className="block text-sm font-medium text-foreground">
                Data limită pentru înregistrări la workshop-uri
              </label>
              <div className="mt-1">
                <input
                  type="datetime-local"
                  id="registrationDeadline"
                  name="registrationDeadline"
                  defaultValue={formatDateTimeLocal(initialSettings.registrationDeadline)}
                  className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Înregistrările la workshop-uri (nu conferințe) vor fi închise automat după această dată. Lăsați gol pentru nelimitat.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="defaultMaxParticipants" className="block text-sm font-medium text-foreground">
                Participanți maximi implicit
              </label>
              <div className="mt-1">
                <input
                  type="number"
                  id="defaultMaxParticipants"
                  name="defaultMaxParticipants"
                  min="1"
                  max="1000"
                  defaultValue={initialSettings.defaultMaxParticipants}
                  className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Ball (Gala) Settings */}
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-medium text-foreground border-b border-border pb-2">
              Mod Eveniment &amp; Setări Bal
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Comutați între modul Workshop (bilete individuale) și modul Bal (bilete multiple cu cantitate).
            </p>
          </div>

          <fieldset>
            <legend className="mb-2 block text-sm font-medium text-foreground">
              Mod activ
            </legend>
            <div className="flex flex-wrap gap-3">
              {(['workshops', 'ball'] as const).map((mode) => (
                <label
                  key={mode}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 py-2 transition-colors hover:bg-muted focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"
                >
                  <input
                    type="radio"
                    name="eventMode"
                    value={mode}
                    defaultChecked={initialSettings.eventMode === mode || (!initialSettings.eventMode && mode === 'workshops')}
                    className="h-4 w-4 border-input text-primary focus:ring-ring"
                  />
                  <span className="text-sm text-foreground capitalize">
                    {mode === 'workshops' ? 'Workshop-uri' : 'Bal'}
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              <strong>Workshop-uri</strong> — pagina de plată și dashboard-ul utilizatorului arată biletele pentru conferință/workshop.
              <br />
              <strong>Bal</strong> — pagina de plată arată biletele de bal cu selector de cantitate.
            </p>
          </fieldset>

          <div>
            <label htmlFor="ballMaxTicketsPerUser" className="block text-sm font-medium text-foreground">
              Număr maxim de bilete de bal per utilizator
            </label>
            <div className="mt-1 max-w-xs">
              <input
                type="number"
                id="ballMaxTicketsPerUser"
                name="ballMaxTicketsPerUser"
                min="1"
                max="50"
                defaultValue={initialSettings.ballMaxTicketsPerUser ?? 2}
                className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="ballTicketAvailableFrom" className="block text-sm font-medium text-foreground">
                Bilete de bal disponibile începând cu
              </label>
              <div className="mt-1">
                <input
                  type="datetime-local"
                  id="ballTicketAvailableFrom"
                  name="ballTicketAvailableFrom"
                  defaultValue={formatDateTimeLocal(initialSettings.ballTicketAvailableFrom)}
                  className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Lăsați gol pentru disponibilitate imediată.</p>
            </div>

            <div>
              <label htmlFor="ballTicketAvailableTo" className="block text-sm font-medium text-foreground">
                Vânzare bilete de bal încheiată pe
              </label>
              <div className="mt-1">
                <input
                  type="datetime-local"
                  id="ballTicketAvailableTo"
                  name="ballTicketAvailableTo"
                  defaultValue={formatDateTimeLocal(initialSettings.ballTicketAvailableTo)}
                  className="block min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-foreground shadow-sm focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Lăsați gol pentru nelimitat.</p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={handleReset}
            disabled={isPending}
            aria-busy={isPending}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-secondary px-4 py-2 font-medium text-secondary-foreground transition-colors hover:bg-secondary/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            Resetează la implicit
          </button>
          
          <button
            type="submit"
            disabled={isPending}
            aria-busy={isPending}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending && <Spinner />}
            {isPending ? 'Se salvează...' : 'Salvează setările'}
          </button>
        </div>
      </form>
    </div>
  )
}
