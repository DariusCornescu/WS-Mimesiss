/**
 * The bottom tab bar renders on public pages, which never load the user's
 * role. The account area records whether the signed-in user is staff so the
 * bar can offer the scanner. This is a navigation hint only: every staff page
 * and API route still checks the role on the server.
 */
const KEY = 'asmm:staff'
export const STAFF_HINT_EVENT = 'asmm:staff-hint'

export function readStaffHint(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function writeStaffHint(isStaff: boolean) {
  try {
    if (isStaff) window.sessionStorage.setItem(KEY, '1')
    else window.sessionStorage.removeItem(KEY)
  } catch {
    // Storage can be unavailable in private mode; the hint is optional.
  }
  window.dispatchEvent(new Event(STAFF_HINT_EVENT))
}
