export type ScannedCode =
  | { kind: 'ticket'; id: string }
  | { kind: 'person'; id: string }

/**
 * Reads a scanned QR code: an issued ticket (/ticket/<objectId>) or a
 * personal attendance code (/qr/<clerkId>). Anything else returns null so
 * the scanner can say the code is unknown.
 */
export function parseScan(raw: string): ScannedCode | null {
  if (raw.includes('/ticket/')) {
    const ticketId = raw.split('/ticket/')[1]?.split(/[?#/]/)[0]?.trim() || ''
    return /^[a-fA-F0-9]{24}$/.test(ticketId) ? { kind: 'ticket', id: ticketId } : null
  }
  if (raw.includes('/qr/')) {
    const userId = raw.split('/qr/')[1]?.split(/[?#/]/)[0]?.trim() || ''
    return /^[A-Za-z0-9_-]{1,128}$/.test(userId) ? { kind: 'person', id: userId } : null
  }
  return null
}

/** The staff page a scanned code belongs to, or null for an unknown code. */
export function scanTarget(raw: string): string | null {
  const code = parseScan(raw)
  if (!code) return null
  return code.kind === 'ticket'
    ? `/dashboard/moderator/tickets/${code.id}`
    : `/dashboard/moderator/attendance/${encodeURIComponent(code.id)}`
}

/** Minimum gap between two decode attempts: about 8 per second. */
export const SCAN_INTERVAL_MS = 125

/** How long an unknown code is ignored before the scanner tries again. */
export const UNKNOWN_CODE_PAUSE_MS = 2000

/** Short buzz on supported phones; silently does nothing elsewhere (iOS). */
export function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  } catch {
    // Some browsers throw when vibration is blocked; feedback is optional.
  }
}

/** Romanian message for a getUserMedia failure, by DOMException name. */
export function cameraErrorMessage(name: string | undefined): string {
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return (
        'Accesul la cameră a fost refuzat. Permiteți camera din setările site-ului ' +
        '(iconița de lângă adresă) și apăsați „Reîncearcă camera”, sau căutați manual mai jos.'
      )
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Nu am găsit nicio cameră pe acest dispozitiv. Căutați manual mai jos.'
    case 'NotReadableError':
    case 'AbortError':
      return 'Camera este folosită de altă aplicație. Închideți-o și apăsați „Reîncearcă camera”.'
    default:
      return 'Nu se poate porni camera. Reîncercați sau căutați manual mai jos.'
  }
}
