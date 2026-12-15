'use server'

import { revalidatePath } from 'next/cache'
import { updateAppSettings, resetAppSettings } from '@/lib/settings'
import { requireRoleAction } from '@/lib/auth'
import { parseWith, settingsInput } from '@/lib/validation'
import { parseBucharestLocal } from '@/lib/bucharest-time'

// Server action errors are masked in production builds, so expected failures
// are returned as values the form can show instead of being thrown.
export type SettingsActionResult = { success: true } | { success: false; error: string }

export async function updateSettings(formData: FormData): Promise<SettingsActionResult> {
  const denied = await requireRoleAction('admin')
  if (denied) return denied

  // datetime-local inputs are Romanian wall-clock time. An empty field
  // clears the stored date (null), which is what the form's help text says.
  let invalidDate = false
  const parseDateTime = (name: string): Date | null => {
    const value = formData.get(name)
    if (typeof value !== 'string' || !value) return null
    const date = parseBucharestLocal(value)
    if (!date) invalidDate = true
    return date
  }

  const updates = {
    // Workshop settings
    globalRegistrationEnabled: formData.get('globalRegistrationEnabled') === 'on',
    paymentsEnabled: formData.get('paymentsEnabled') === 'on',
    workshopVisibleToPublic: formData.get('workshopVisibleToPublic') === 'on',
    allowCancelRegistration: formData.get('allowCancelRegistration') === 'on',
    registrationStartTime: parseDateTime('registrationStartTime'),
    registrationDeadline: parseDateTime('registrationDeadline'),
    ticketSalesStartTime: parseDateTime('ticketSalesStartTime'),
    defaultMaxParticipants: parseInt(formData.get('defaultMaxParticipants') as string) || 20,
    // Event mode and ball settings
    eventMode: (formData.get('eventMode') as string) === 'ball' ? 'ball' as const : 'workshops' as const,
    ballMaxTicketsPerUser: parseInt(formData.get('ballMaxTicketsPerUser') as string) || 2,
    ballTicketAvailableFrom: parseDateTime('ballTicketAvailableFrom'),
    ballTicketAvailableTo: parseDateTime('ballTicketAvailableTo'),
    offerTicketId: (formData.get('offerTicketId') as string) || null,
    offerStartsAt: parseDateTime('offerStartsAt'),
    offerEndsAt: parseDateTime('offerEndsAt'),
  }

  if (invalidDate) return { success: false, error: 'Una dintre date este invalidă.' }

  const parsed = parseWith(settingsInput, updates)
  if (!parsed.ok) return { success: false, error: parsed.error }

  try {
    await updateAppSettings(parsed.data)
  } catch (error) {
    console.error('Error updating settings:', error)
    return { success: false, error: 'Setările nu au putut fi actualizate. Încearcă din nou.' }
  }

  // Revalidate pages that might use settings
  revalidatePath('/admin/settings')
  revalidatePath('/congres/workshops')
  revalidatePath('/payment')
  revalidatePath('/')

  return { success: true }
}

export async function resetSettings(): Promise<SettingsActionResult> {
  const denied = await requireRoleAction('admin')
  if (denied) return denied

  try {
    // Reset settings to defaults
    await resetAppSettings()
  } catch (error) {
    console.error('Error resetting settings:', error)
    return { success: false, error: 'Setările nu au putut fi resetate. Încearcă din nou.' }
  }

  // Revalidate pages that might use settings
  revalidatePath('/admin/settings')
  revalidatePath('/congres/workshops')
  revalidatePath('/payment')
  revalidatePath('/')

  return { success: true }
}
