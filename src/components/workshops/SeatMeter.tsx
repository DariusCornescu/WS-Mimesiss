import { seatLabel, seatState } from '@/lib/workshop-feed'

interface SeatMeterProps {
  currentParticipants: number
  maxParticipants: number
  className?: string
}

const fillClass = { open: 'bg-accent', low: 'bg-warning', full: 'bg-transparent' } as const
const textClass = { open: 'text-muted-foreground', low: 'text-warning', full: 'font-semibold text-foreground' } as const

/**
 * Seats left in a capped workshop, as an accessible meter. The track and the
 * fill come from tokens only, so the bar reads on both the light public
 * surface and the dark account area. The fill shows the seats still free and
 * turns to the warning colour under 20%.
 */
export default function SeatMeter({ currentParticipants, maxParticipants, className = '' }: SeatMeterProps) {
  const seats = seatState(currentParticipants, maxParticipants)
  const label = seatLabel(seats)
  return (
    <div className={`flex items-center gap-3 ${className}`} data-level={seats.level}>
      <div
        role="meter"
        aria-label="Locuri libere"
        aria-valuemin={0}
        aria-valuemax={seats.max}
        aria-valuenow={seats.remaining}
        aria-valuetext={label}
        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full border border-border bg-muted"
      >
        <div
          className={`h-full rounded-full ${fillClass[seats.level]} transition-[width] duration-300 motion-reduce:transition-none`}
          style={{ width: `${Math.round(seats.ratio * 100)}%` }}
        />
      </div>
      <span className={`shrink-0 text-xs font-medium tabular-nums ${textClass[seats.level]}`} aria-hidden="true">{label}</span>
    </div>
  )
}
