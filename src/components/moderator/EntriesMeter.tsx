interface EntriesMeterProps {
  remaining: number
  allowed: number
  className?: string
}

/**
 * Entries left on a ticket with several entries (one per workshop), exposed
 * as a meter so screen readers hear "2 intrări rămase din 3" instead of a
 * bare bar.
 */
export default function EntriesMeter({ remaining, allowed, className = '' }: EntriesMeterProps) {
  const left = Math.max(0, Math.min(remaining, allowed))
  const percent = allowed > 0 ? Math.round((left / allowed) * 100) : 0
  const text = `${left} ${left === 1 ? 'intrare rămasă' : 'intrări rămase'} din ${allowed}`

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">Intrări rămase</span>
        <span className="font-semibold tabular-nums text-foreground">
          {left} <span className="font-normal text-muted-foreground">din {allowed}</span>
        </span>
      </div>
      <div
        role="meter"
        aria-label="Intrări rămase"
        aria-valuemin={0}
        aria-valuemax={allowed}
        aria-valuenow={left}
        aria-valuetext={text}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={`h-full rounded-full ${left > 0 ? 'bg-success' : 'bg-warning'}`}
          style={{ width: `${left > 0 ? percent : 100}%` }}
        />
      </div>
    </div>
  )
}
