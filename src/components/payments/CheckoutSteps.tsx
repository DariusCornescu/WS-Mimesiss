const STEPS = ['Bilet', 'Plată', 'Confirmare'] as const

interface CheckoutStepsProps {
  /** Zero-based index of the step on screen. */
  current: number
}

/**
 * Three-step progress for the purchase flow. The current step carries
 * aria-current="step"; finished steps are announced as such, so the list
 * reads correctly without relying on colour.
 */
export default function CheckoutSteps({ current }: CheckoutStepsProps) {
  return (
    <nav aria-label="Pașii cumpărării">
      <ol className="grid grid-cols-3 gap-2">
        {STEPS.map((label, index) => {
          const state = index < current ? 'complete' : index === current ? 'current' : 'upcoming'
          return (
            <li
              key={label}
              data-state={state}
              aria-current={state === 'current' ? 'step' : undefined}
              className="group min-w-0"
            >
              <span
                aria-hidden="true"
                className="block h-1 rounded-full bg-border group-data-[state=complete]:bg-accent group-data-[state=current]:bg-accent"
              />
              <span className="mt-2 flex items-baseline gap-1.5 text-xs font-medium text-muted-foreground group-data-[state=current]:text-foreground">
                <span className="tabular-nums">{index + 1}.</span>
                <span className="truncate">{label}</span>
                {state === 'complete' && <span className="sr-only">(finalizat)</span>}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
