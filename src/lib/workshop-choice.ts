import type { AppSettingsPlain } from '@/lib/settings'

/**
 * Whether participants can pick their workshops right now. Used only for the
 * wording shown after a purchase; registration itself checks its own gates.
 * The workshop list must be published and an edition active, or the link
 * would lead to an empty page.
 */
export function workshopChoiceOpen(
  settings: Pick<AppSettingsPlain, 'globalRegistrationEnabled' | 'workshopVisibleToPublic' | 'registrationStartTime' | 'registrationDeadline'>,
  hasActiveEdition: boolean,
  now = Date.now(),
): boolean {
  if (!settings.globalRegistrationEnabled || !settings.workshopVisibleToPublic || !hasActiveEdition) return false
  if (settings.registrationStartTime && Date.parse(settings.registrationStartTime) > now) return false
  if (settings.registrationDeadline && Date.parse(settings.registrationDeadline) < now) return false
  return true
}
