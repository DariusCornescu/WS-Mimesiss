'use client';

import { useEffect, useState } from 'react';
import { FaCheck } from 'react-icons/fa';
import { describeLastValidation } from '@/components/moderator/ticket-state';

interface AttendanceToggleProps {
  registrationId: string;
  userId: string;
  initialStatus: boolean;
  confirmedAt?: string;
  /** Only admins may undo a confirmed attendance; the API enforces it too. */
  canRevoke?: boolean;
}

/** How long a success message stays next to the button. */
const MESSAGE_MS = 4000;

export default function AttendanceToggle({
  registrationId,
  userId,
  initialStatus,
  confirmedAt: initialConfirmedAt,
  canRevoke = false
}: AttendanceToggleProps) {
  const [confirmed, setConfirmed] = useState(initialStatus);
  const [confirmedAt, setConfirmedAt] = useState(initialConfirmedAt ?? null);
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (message?.type !== 'success') return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  const toggleAttendance = async () => {
    setUpdating(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/admin/attendance/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationId, confirmed: !confirmed }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Eroare la actualizarea prezenței');

      setConfirmed(!confirmed);
      setConfirmedAt(!confirmed ? new Date().toISOString() : null);
      setMessage({ text: result.message || (!confirmed ? 'Prezența a fost confirmată' : 'Prezența a fost anulată'), type: 'success' });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Eroare la actualizarea prezenței', type: 'error' });
      console.error('Error updating attendance:', error);
    } finally {
      setUpdating(false);
    }
  };

  const when = confirmed ? describeLastValidation(confirmedAt) : null;

  return (
    <div className="space-y-3" data-state={confirmed ? 'confirmed' : 'pending'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span className={`status-chip ${confirmed ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'}`}>
            {confirmed && <FaCheck className="h-3 w-3" aria-hidden="true" />}
            {confirmed ? 'Prezență confirmată' : 'Prezență neconfirmată'}
          </span>
          {when && <p className="mt-1.5 text-sm text-muted-foreground">Confirmată {when}</p>}
        </div>

        {confirmed && !canRevoke ? (
          <p className="text-sm text-muted-foreground sm:max-w-[16rem] sm:text-right">Doar un administrator poate anula prezența.</p>
        ) : (
          <button
            type="button"
            onClick={toggleAttendance}
            disabled={updating}
            aria-busy={updating}
            className={`${confirmed ? 'btn-danger' : 'btn-primary'} w-full sm:w-auto`}
          >
            {updating ? (
              <>
                <span className="h-4 w-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" aria-hidden="true" />
                Se actualizează…
              </>
            ) : confirmed ? 'Anulează prezența' : 'Confirmă prezența'}
          </button>
        )}
      </div>

      {message && (
        <p
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-3 py-2 text-sm font-medium ${
            message.type === 'success'
              ? 'border-success/40 bg-success/10 text-success'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
