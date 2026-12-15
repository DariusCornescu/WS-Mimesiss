'use client';

import { FaClock } from 'react-icons/fa';
import { useNow } from '@/components/ui/Countdown';

interface RegistrationCountdownProps {
  startTime?: string | null; // ISO string - when registrations open
  deadline?: string | null; // ISO string - when registrations close
  /** Server time in epoch seconds, used until the browser clock is known. */
  renderedAt: number;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

type CountdownPhase = 'before-start' | 'open' | 'closed';

function split(differenceMs: number): TimeLeft {
  return {
    days: Math.floor(differenceMs / (1000 * 60 * 60 * 24)),
    hours: Math.floor((differenceMs / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((differenceMs / 1000 / 60) % 60),
    seconds: Math.floor((differenceMs / 1000) % 60),
  };
}

export function countdownState(nowMs: number, startTime?: string | null, deadline?: string | null): { timeLeft: TimeLeft | null; phase: CountdownPhase } {
  const startTimestamp = startTime ? new Date(startTime).getTime() : null;
  const deadlineTimestamp = deadline ? new Date(deadline).getTime() : null;
  if (startTimestamp && nowMs < startTimestamp) return { phase: 'before-start', timeLeft: split(startTimestamp - nowMs) };
  if (deadlineTimestamp && nowMs > deadlineTimestamp) return { phase: 'closed', timeLeft: null };
  if (deadlineTimestamp && nowMs < deadlineTimestamp) return { phase: 'open', timeLeft: split(deadlineTimestamp - nowMs) };
  // No times set or registration is open indefinitely
  return { phase: 'open', timeLeft: null };
}

const pad = (value: number) => String(value).padStart(2, '0');

/** "2 zile 05:12:09": days in words, the rest as a clock that never wraps. */
function Remaining({ timeLeft }: { timeLeft: TimeLeft }) {
  return (
    <span className="whitespace-nowrap font-semibold tabular-nums text-foreground">
      {timeLeft.days > 0 && <>{timeLeft.days} {timeLeft.days === 1 ? 'zi' : 'zile'}{' '}</>}
      {pad(timeLeft.hours)}:{pad(timeLeft.minutes)}:{pad(timeLeft.seconds)}
    </span>
  );
}

const formatMoment = (iso: string) => new Date(iso).toLocaleDateString('ro-RO', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest',
});

const boxClass = 'mb-8 flex flex-col gap-1 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4';

export default function RegistrationCountdown({ startTime, deadline, renderedAt }: RegistrationCountdownProps) {
  // The server time stands in until hydration, so the first paint already
  // shows the right phase instead of a placeholder 'closed' banner.
  const now = (useNow() ?? renderedAt) * 1000;
  const { timeLeft, phase } = countdownState(now, startTime, deadline);

  // Registration hasn't started yet
  if (phase === 'before-start' && timeLeft && startTime) {
    return (
      <section className={`${boxClass} border-warning/50 bg-warning/10`} aria-label="Înscrieri la workshopuri" data-phase={phase}>
        <p className="flex min-w-0 items-center gap-2 text-foreground">
          <FaClock className="shrink-0 text-warning" aria-hidden="true" />
          <span>Înregistrările la workshop-uri se deschid în</span>
        </p>
        <p className="flex flex-wrap items-baseline gap-x-2 pl-6 sm:pl-0">
          <Remaining timeLeft={timeLeft} />
          <time dateTime={startTime} className="text-xs text-muted-foreground">{formatMoment(startTime)}</time>
        </p>
      </section>
    );
  }

  // Registration is closed
  if (phase === 'closed') {
    return (
      <section className={`${boxClass} border-border bg-muted`} aria-label="Înscrieri la workshopuri" data-phase={phase}>
        <p className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
          <FaClock className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Înregistrările la workshop-uri s-au încheiat</span>
        </p>
        <p className="pl-6 text-muted-foreground sm:pl-0">Conferințele rămân deschise.</p>
      </section>
    );
  }

  // Registration is open - show deadline countdown if available
  if (phase === 'open' && timeLeft && deadline) {
    return (
      <section className={`${boxClass} border-border bg-card`} aria-label="Înscrieri la workshopuri" data-phase={phase}>
        <p className="flex min-w-0 items-center gap-2 text-foreground">
          <FaClock className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>Timp rămas pentru înregistrări la workshop-uri</span>
        </p>
        <p className="flex flex-wrap items-baseline gap-x-2 pl-6 sm:pl-0">
          <Remaining timeLeft={timeLeft} />
          <span className="text-xs text-muted-foreground">
            până pe <time dateTime={deadline}>{formatMoment(deadline)}</time>. Conferințele rămân deschise pentru înregistrare.
          </span>
        </p>
      </section>
    );
  }

  // Registration is open but no deadline set
  return null;
}
