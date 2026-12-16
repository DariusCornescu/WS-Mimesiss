'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { FaEllipsisV, FaSearch, FaTimes } from 'react-icons/fa'
import { deleteUser, getUserDeletionImpact, updateUserRole } from '@/app/admin/users/actions'
import type { User, UserType } from '@/types/models'
import SimpleUserQRCode from '@/components/SimpleUserQRCode'
import Sheet from '@/components/ui/Sheet'
import Field from '@/components/ui/Field'

interface UserListProps {
  users: User[]
  currentUserId: string
  onRefresh?: () => Promise<void>
}

/** What the user sheet shows. On phones it opens on the action list. */
type SheetView = 'actions' | 'edit' | 'delete' | 'qr'

type Role = User['role']

const ROLE_LABELS: Record<Role, string> = { admin: 'Administrator', moderator: 'Moderator', user: 'Utilizator' }
const USER_TYPE_LABELS: Record<UserType, string> = { student: 'Student', elev: 'Elev', rezident: 'Rezident' }

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-solid border-current border-r-transparent motion-reduce:animate-none"
    />
  )
}

const formatDate = (date: Date | number | null) => {
  if (!date) return 'Niciodată'
  return new Date(date).toLocaleDateString('ro-RO', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const getDisplayName = (user: User) => {
  if (user.firstName || user.lastName) return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()
  return user.email.split('@')[0]
}

const userTypeLabel = (user: User) => (user.userType ? USER_TYPE_LABELS[user.userType] ?? user.userType : 'Nespecificat')

function RoleBadge({ role }: { role: Role }) {
  const tone = role === 'admin'
    ? 'border-secondary bg-secondary/50 text-secondary-foreground'
    : role === 'moderator' ? 'border-accent/40 text-accent' : 'border-border text-muted-foreground'
  return <span className={`status-chip border ${tone}`}>{ROLE_LABELS[role]}</span>
}

/** Only the exceptional state is shown: a record that exists in the auth provider but not here. */
function SyncBadge({ user }: { user: User }) {
  if (user._id) return null
  return <span className="status-chip border border-warning/40 text-warning">Doar în Clerk</span>
}

export default function UserList({ users, currentUserId, onRefresh }: UserListProps) {
  const [dropdownOpen, setDropdownOpen] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  // The sheet keeps its last user and view while it animates closed.
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetUserId, setSheetUserId] = useState<string | null>(null)
  const [view, setView] = useState<SheetView>('actions')
  const [editData, setEditData] = useState<{ role: Role; userType: UserType | '' }>({ role: 'user', userType: '' })
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [deletionImpact, setDeletionImpact] = useState<
    | { userId: string; activeTickets: number; registrations: number }
    | { userId: string; error: string }
    | null
  >(null)
  const viewFocus = useRef<HTMLElement | null>(null)
  const viewChanged = useRef(false)

  const router = useRouter()

  useEffect(() => {
    if (!dropdownOpen) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDropdownOpen(null)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [dropdownOpen])

  // Opening a view, or switching views inside the open sheet, puts focus on
  // the view's first control (the safe choice in a confirmation) instead of
  // leaving it on a button that was just removed. Runs after the sheet's own
  // effect has opened the dialog.
  useEffect(() => {
    if (!viewChanged.current || !sheetOpen) return
    viewChanged.current = false
    viewFocus.current?.focus()
  }, [view, sheetOpen, sheetUserId])

  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users
    const query = searchQuery.toLowerCase()
    return users.filter(user => {
      const name = `${user.firstName || ''} ${user.lastName || ''}`.toLowerCase()
      return name.includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.role.toLowerCase().includes(query) ||
        (user.userType || '').toLowerCase().includes(query)
    })
  }, [users, searchQuery])

  const sheetUser = sheetUserId ? users.find(user => user.clerkId === sheetUserId) : undefined

  const showView = (user: User, next: SheetView) => {
    setMessage('')
    setError('')
    if (next === 'edit') setEditData({ role: user.role, userType: user.userType || '' })
    if (next === 'delete') {
      setDeletionImpact(null)
      // Count what the delete would cancel so the confirmation can state it.
      getUserDeletionImpact(user.clerkId)
        .then(result => {
          setDeletionImpact(result.success
            ? { userId: user.clerkId, activeTickets: result.activeTickets, registrations: result.registrations }
            : { userId: user.clerkId, error: result.error })
        })
        .catch(() => {
          setDeletionImpact({ userId: user.clerkId, error: 'Nu am putut verifica biletele și înscrierile utilizatorului.' })
        })
    }
    viewChanged.current = true
    setSheetUserId(user.clerkId)
    setView(next)
    setSheetOpen(true)
  }

  const closeSheet = () => {
    if (isPending) return
    setSheetOpen(false)
    setError('')
  }

  const handleSave = (userId: string) => {
    startTransition(async () => {
      try {
        setError('')
        const formData = new FormData()
        formData.append('userId', userId)
        formData.append('role', editData.role)
        formData.append('userType', editData.userType)

        const result = await updateUserRole(formData)
        if (!result.success) {
          setError(result.error)
          return
        }
        setMessage(result.message)
        setSheetOpen(false)
        if (onRefresh) await onRefresh()
      } catch (err) {
        console.error('Error updating user:', err)
        setError(err instanceof Error ? err.message : 'A apărut o eroare.')
      }
    })
  }

  const confirmDeleteUser = (userId: string) => {
    startTransition(async () => {
      try {
        setError('')
        const formData = new FormData()
        formData.append('userId', userId)

        const result = await deleteUser(formData)
        if (!result.success) {
          setError(result.error)
          return
        }
        setMessage(result.message)
        setSheetOpen(false)
        if (onRefresh) await onRefresh()
      } catch (err) {
        console.error('Error deleting user:', err)
        setError(err instanceof Error ? err.message : 'A apărut o eroare.')
      }
    })
  }

  const openAttendance = (userId: string) => {
    setDropdownOpen(null)
    setSheetOpen(false)
    router.push(`/admin/attendance/${userId}`)
  }

  const menuItemClass = 'flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50'

  /** Desktop overflow menu; phones get the same actions in the sheet. */
  const renderActionMenu = (user: User) => {
    const isCurrentUser = user.clerkId === currentUserId
    const isOpen = dropdownOpen === user.clerkId
    const menuId = `user-actions-${user.clerkId}`
    const triggerId = `${menuId}-trigger`

    const focusMenuItem = (position: 'first' | 'last') => {
      setDropdownOpen(user.clerkId)
      window.requestAnimationFrame(() => {
        const items = document.getElementById(menuId)?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
        const item = position === 'first' ? items?.[0] : items?.[items.length - 1]
        item?.focus()
      })
    }

    const choose = (next: SheetView) => {
      setDropdownOpen(null)
      showView(user, next)
    }

    return (
      <div className="relative flex-shrink-0">
        <button
          id={triggerId}
          type="button"
          onClick={() => setDropdownOpen(isOpen ? null : user.clerkId)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              focusMenuItem(event.key === 'ArrowDown' ? 'first' : 'last')
            }
          }}
          disabled={isPending}
          className="btn-icon border border-border text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={`Acțiuni pentru ${getDisplayName(user)}`}
          aria-controls={menuId}
          aria-expanded={isOpen}
          aria-haspopup="menu"
        >
          <FaEllipsisV aria-hidden="true" className="h-4 w-4" />
        </button>

        {isOpen && (
          <>
            <button
              type="button"
              tabIndex={-1}
              className="fixed inset-0 z-30 cursor-default bg-transparent"
              onClick={() => setDropdownOpen(null)}
              aria-label="Închide meniul de acțiuni"
            />
            <div
              id={menuId}
              role="menu"
              aria-label={`Acțiuni pentru ${getDisplayName(user)}`}
              data-state="open"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-56 overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-xl"
              onKeyDown={(event) => {
                const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'))
                const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement)

                if (event.key === 'Escape') {
                  event.preventDefault()
                  event.stopPropagation()
                  setDropdownOpen(null)
                  document.getElementById(triggerId)?.focus()
                } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault()
                  const direction = event.key === 'ArrowDown' ? 1 : -1
                  const nextIndex = currentIndex < 0 ? 0 : (currentIndex + direction + items.length) % items.length
                  items[nextIndex]?.focus()
                } else if (event.key === 'Home' || event.key === 'End') {
                  event.preventDefault()
                  items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
                }
              }}
            >
              <button type="button" role="menuitem" onClick={() => choose('edit')} disabled={isCurrentUser} className={menuItemClass}>Editează</button>
              <button type="button" role="menuitem" onClick={() => openAttendance(user.clerkId)} className={menuItemClass}>Prezență</button>
              <button type="button" role="menuitem" onClick={() => choose('qr')} className={menuItemClass}>Cod QR</button>
              <div className="my-1 border-t border-border" role="separator" />
              <button type="button" role="menuitem" onClick={() => choose('delete')} disabled={isCurrentUser} className={`${menuItemClass} text-destructive hover:bg-destructive/10`}>Șterge</button>
            </div>
          </>
        )}
      </div>
    )
  }

  const sheetTitle = !sheetUser
    ? 'Utilizator'
    : view === 'edit' ? 'Editează utilizatorul'
      : view === 'delete' ? 'Ștergi utilizatorul?'
        : view === 'qr' ? `Cod QR pentru ${getDisplayName(sheetUser)}`
          : getDisplayName(sheetUser)

  const sheetDescription = !sheetUser ? undefined
    : view === 'qr' ? 'Scanează codul pentru a confirma prezența.'
      : view === 'delete' ? `${getDisplayName(sheetUser)} va fi șters definitiv.`
        : sheetUser.email

  const isSheetUserSelf = sheetUser?.clerkId === currentUserId

  const sheetFooter = !sheetUser ? undefined
    : view === 'edit' ? (
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={closeSheet} disabled={isPending} className="btn-secondary">Anulează</button>
        <button type="button" onClick={() => handleSave(sheetUser.clerkId)} disabled={isPending} aria-busy={isPending} className="btn-primary">
          {isPending && <Spinner />}
          {isPending ? 'Se salvează…' : 'Salvează'}
        </button>
      </div>
    ) : view === 'delete' ? (
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" ref={element => { viewFocus.current = element }} onClick={closeSheet} disabled={isPending} className="btn-secondary">Anulează</button>
        <button type="button" onClick={() => confirmDeleteUser(sheetUser.clerkId)} disabled={isPending} aria-busy={isPending} className="btn border border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90">
          {isPending && <Spinner />}
          {isPending ? 'Se șterge…' : 'Șterge definitiv'}
        </button>
      </div>
    ) : undefined

  const sheetActionClass = 'flex min-h-12 w-full items-center rounded-lg px-3 text-left text-base font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="space-y-4">
      {message && (
        <div role="status" aria-live="polite" className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm font-medium text-foreground">
          {message}
        </div>
      )}

      {error && !sheetOpen && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {error}
        </div>
      )}

      <div className="relative">
        <label htmlFor="user-search" className="sr-only">Caută utilizatori</label>
        <FaSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id="user-search"
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder="Nume, email, rol sau categorie"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          className="field pl-11 pr-12"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-0.5 top-1/2 -translate-y-1/2 btn-icon text-muted-foreground"
            aria-label="Șterge căutarea"
          >
            <FaTimes aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
      </div>

      <p className="px-1 text-sm text-muted-foreground" aria-live="polite">
        {searchQuery
          ? <><span className="font-semibold text-foreground">{filteredUsers.length}</span> din {users.length} utilizatori</>
          : <><span className="font-semibold text-foreground">{users.length}</span> utilizatori în total</>}
      </p>

      {filteredUsers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <p className="text-base font-semibold text-foreground">Niciun utilizator găsit</p>
          <p className="mt-1 text-sm text-muted-foreground">Încearcă alt nume sau altă adresă de email.</p>
        </div>
      ) : (
        <>
          {/* Phones: one card per user, actions in a bottom sheet. */}
          <ul className="grid gap-3 sm:grid-cols-2 md:hidden">
            {filteredUsers.map(user => {
              const isCurrentUser = user.clerkId === currentUserId
              return (
                <li
                  key={user.clerkId}
                  data-current={isCurrentUser ? '' : undefined}
                  className="rounded-xl border border-border bg-card p-4 data-[current]:border-accent/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
                        <span className="min-w-0 break-words">{getDisplayName(user)}</span>
                        {isCurrentUser && <span className="status-chip border border-accent/40 text-accent">Tu</span>}
                      </p>
                      <p className="mt-0.5 break-all text-sm text-muted-foreground">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => showView(user, 'actions')}
                      disabled={isPending}
                      className="btn-icon -mr-2 -mt-1 text-muted-foreground"
                      aria-label={`Acțiuni pentru ${getDisplayName(user)}`}
                      aria-haspopup="dialog"
                    >
                      <FaEllipsisV aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <RoleBadge role={user.role} />
                    <SyncBadge user={user} />
                    <span className="text-sm text-muted-foreground">{userTypeLabel(user)}</span>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
            <table className="w-full table-fixed">
              <caption className="sr-only">Utilizatori și acțiuni administrative</caption>
              <thead className="border-b border-border bg-muted/40">
                <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th scope="col" className="px-4 py-3">Utilizator</th>
                  <th scope="col" className="w-36 px-4 py-3">Rol</th>
                  <th scope="col" className="hidden w-28 px-4 py-3 xl:table-cell">Categorie</th>
                  <th scope="col" className="hidden w-44 px-4 py-3 xl:table-cell">Înregistrat</th>
                  <th scope="col" className="w-20 px-4 py-3 text-right"><span className="sr-only">Acțiuni</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map(user => {
                  const isCurrentUser = user.clerkId === currentUserId
                  return (
                    <tr key={user.clerkId} aria-current={isCurrentUser ? 'true' : undefined} className="transition-colors hover:bg-muted/40 aria-[current=true]:bg-accent/5">
                      <td className="px-4 py-3">
                        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          <span className="truncate">{getDisplayName(user)}</span>
                          {isCurrentUser && <span className="status-chip flex-shrink-0 border border-accent/40 text-accent">Tu</span>}
                        </p>
                        <p className="truncate text-sm text-muted-foreground" title={user.email}>{user.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5"><RoleBadge role={user.role} /><SyncBadge user={user} /></div>
                      </td>
                      <td className="hidden px-4 py-3 text-sm text-foreground xl:table-cell">{userTypeLabel(user)}</td>
                      <td className="hidden px-4 py-3 text-sm text-muted-foreground xl:table-cell">{formatDate(user.createdAt)}</td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end">{renderActionMenu(user)}</div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Sheet open={sheetOpen} onClose={closeSheet} title={sheetTitle} description={sheetDescription} footer={sheetFooter}>
        {sheetUser && view === 'actions' && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 text-sm">
              <div><dt className="text-muted-foreground">Rol</dt><dd className="mt-0.5 font-medium">{ROLE_LABELS[sheetUser.role]}</dd></div>
              <div><dt className="text-muted-foreground">Categorie</dt><dd className="mt-0.5 font-medium">{userTypeLabel(sheetUser)}</dd></div>
              <div className="col-span-2"><dt className="text-muted-foreground">Înregistrat</dt><dd className="mt-0.5">{formatDate(sheetUser.createdAt)}</dd></div>
            </dl>
            <div className="-mx-2 grid gap-1">
              <button type="button" onClick={() => showView(sheetUser, 'edit')} disabled={isSheetUserSelf} className={sheetActionClass}>Editează rolul și categoria</button>
              <button type="button" onClick={() => openAttendance(sheetUser.clerkId)} className={sheetActionClass}>Prezență</button>
              <button type="button" onClick={() => showView(sheetUser, 'qr')} className={sheetActionClass}>Cod QR</button>
              <button type="button" onClick={() => showView(sheetUser, 'delete')} disabled={isSheetUserSelf} className={`${sheetActionClass} text-destructive hover:bg-destructive/10`}>Șterge utilizatorul</button>
            </div>
            {isSheetUserSelf && <p className="text-sm text-muted-foreground">Nu îți poți modifica sau șterge propriul cont de aici.</p>}
          </div>
        )}

        {sheetUser && view === 'edit' && (
          <div className="space-y-4" aria-busy={isPending}>
            {error && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{error}</div>}
            <Field id="edit-user-role" label="Rol" description="Moderatorii pot scana bilete; administratorii au acces complet.">
              {control => (
                <select
                  {...control}
                  ref={element => { viewFocus.current = element }}
                  value={editData.role}
                  onChange={(event) => setEditData({ ...editData, role: event.target.value as Role })}
                  className="field"
                  disabled={isPending}
                >
                  <option value="user">Utilizator</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Administrator</option>
                </select>
              )}
            </Field>
            <Field id="edit-user-type" label="Tip utilizator">
              {control => (
                <select
                  {...control}
                  value={editData.userType}
                  onChange={(event) => setEditData({ ...editData, userType: event.target.value as UserType })}
                  className="field"
                  disabled={isPending}
                >
                  <option value="" disabled>Selectează tip</option>
                  <option value="student">Student</option>
                  <option value="elev">Elev</option>
                  <option value="rezident">Rezident</option>
                </select>
              )}
            </Field>
          </div>
        )}

        {sheetUser && view === 'delete' && (
          <div className="space-y-3" aria-busy={isPending}>
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm leading-6 text-foreground" aria-live="polite">
              {deletionImpact?.userId !== sheetUser.clerkId ? (
                <p>Se verifică biletele și înscrierile utilizatorului…</p>
              ) : 'error' in deletionImpact ? (
                <p>{deletionImpact.error} Toate biletele active și înscrierile lui vor fi anulate.</p>
              ) : (
                <p>
                  Se vor anula {deletionImpact.activeTickets === 1 ? '1 bilet activ' : `${deletionImpact.activeTickets} bilete active`} (inclusiv cele plătite)
                  {' '}și {deletionImpact.registrations === 1 ? '1 înscriere' : `${deletionImpact.registrations} înscrieri`} la workshopuri.
                </p>
              )}
              <p className="mt-2">Contul de autentificare va fi șters. Această acțiune nu poate fi anulată.</p>
            </div>
            {error && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{error}</div>}
          </div>
        )}

        {sheetUser && view === 'qr' && (
          <SimpleUserQRCode userId={sheetUser.clerkId} userName={getDisplayName(sheetUser)} />
        )}
      </Sheet>
    </div>
  )
}
