'use client'

import { useEffect, useId, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { FaTrash } from 'react-icons/fa'
import { deleteProject } from '@/app/admin/proiecte/actions'

interface DeleteProjectButtonProps {
  id: string
  title: string
  isPublished: boolean
}

/** Two-step delete: a mistaken tap on a phone only opens the confirmation. */
export default function DeleteProjectButton({ id, title, isPublished }: DeleteProjectButtonProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()
  const confirmTitleId = useId()
  const confirmButtonRef = useRef<HTMLButtonElement>(null)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const router = useRouter()

  useEffect(() => {
    if (isConfirming) confirmButtonRef.current?.focus()
  }, [isConfirming])

  const handleCancel = () => {
    setIsConfirming(false)
    setError('')
    requestAnimationFrame(() => deleteButtonRef.current?.focus())
  }

  const handleDelete = () => {
    setError('')
    startTransition(async () => {
      try {
        const result = await deleteProject(id)
        if (result.error) {
          setError(result.error)
          return
        }
        router.refresh()
      } catch (caughtError) {
        console.error('Error deleting project:', caughtError)
        setError('Proiectul nu a putut fi șters. Încearcă din nou.')
      }
    })
  }

  if (!isConfirming) {
    return (
      <button
        ref={deleteButtonRef}
        type="button"
        onClick={() => {
          setError('')
          setIsConfirming(true)
        }}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
        aria-label={`Șterge proiectul ${title}`}
      >
        <FaTrash aria-hidden="true" className="h-3.5 w-3.5" />
        Șterge
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-labelledby={confirmTitleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !isPending) handleCancel()
      }}
      className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 sm:col-span-2"
    >
      <p id={confirmTitleId} className="text-sm font-medium text-foreground">
        Ștergi proiectul &bdquo;{title}&rdquo;?
      </p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        {isPublished
          ? 'Proiectul este publicat și va dispărea imediat de pe site. Ștergerea este permanentă și nu poate fi anulată.'
          : 'Ciorna va fi ștearsă permanent și nu poate fi recuperată.'}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button
          ref={confirmButtonRef}
          type="button"
          onClick={handleDelete}
          disabled={isPending}
          aria-busy={isPending}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Se șterge…' : 'Da, șterge'}
        </button>
        <button
          type="button"
          onClick={handleCancel}
          disabled={isPending}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          Anulează
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
