'use client'

import { useRef, type KeyboardEvent } from 'react'

interface FilterOption<T extends string> {
  value: T
  label: string
}

interface FilterChipsProps<T extends string> {
  label: string
  options: readonly FilterOption<T>[]
  value: T
  onChange: (value: T) => void
}

/**
 * Single-select toggle group of chips. Each chip is a toggle button with
 * aria-pressed; one tab stop for the group, arrow keys (and Home/End) move
 * focus between chips, Enter or Space selects. The row scrolls sideways on
 * narrow screens instead of wrapping.
 */
export default function FilterChips<T extends string>({ label, options, value, onChange }: FilterChipsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value))

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (index === 0 ? last : index - 1)
        : event.key === 'Home' ? 0
          : event.key === 'End' ? last
            : null
    if (next === null) return
    event.preventDefault()
    const target = refs.current[next]
    target?.focus()
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          ref={element => { refs.current[index] = element }}
          type="button"
          className="chip min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-pressed={option.value === value}
          tabIndex={index === selectedIndex ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={event => onKeyDown(event, index)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
