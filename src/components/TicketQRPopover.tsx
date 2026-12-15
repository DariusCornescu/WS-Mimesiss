'use client'

import { useState } from 'react'
import QRCode from 'qrcode'
import { FaQrcode } from 'react-icons/fa'
import { BRAND } from '@/lib/brand'
import EntryView from '@/components/wallet/EntryView'

interface TicketQRPopoverProps {
  /** Path the QR encodes, e.g. /ticket/{issuedTicketId} or /qr/{clerkId}. */
  qrPath: string
  /** Accessible name of the pass, e.g. "Bilet Bal #0007". */
  ticketLabel: string
  eventLabel: string
  title: string
  number?: string | null
  holder?: string | null
  /** Shown under the holder, e.g. the workshops the ticket covers. */
  detail?: string | null
  /** Visible button text. */
  actionLabel?: string
  variant?: 'primary' | 'secondary'
}

/** QR rendered at twice the largest display size so it stays sharp on dense screens. */
const QR_PIXELS = 680

/**
 * The visible "show at the entrance" action of a pass. The QR is rendered on
 * first tap; a failure is reported inline and the entry view stays closed.
 */
export default function TicketQRPopover({ qrPath, ticketLabel, eventLabel, title, number, holder, detail, actionLabel = 'Arată la intrare', variant = 'primary' }: TicketQRPopoverProps) {
  const [open, setOpen] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleOpen = async () => {
    // Not `disabled`: disabling the focused trigger would drop focus, and the
    // entry view returns focus to it on close.
    if (busy) return
    setError('')
    if (!qrDataUrl) {
      setBusy(true)
      try {
        const dataUrl = await QRCode.toDataURL(`${window.location.origin}${qrPath}`, {
          width: QR_PIXELS,
          margin: 2,
          // Deep burgundy, not the UI primary: the scanner needs the contrast.
          color: { dark: BRAND.primaryDeep, light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        })
        setQrDataUrl(dataUrl)
      } catch (err) {
        console.error('Error generating ticket QR code:', err)
        setError('Nu am putut genera codul QR. Apasă din nou pentru a reîncerca.')
        return
      } finally {
        setBusy(false)
      }
    }
    setOpen(true)
  }

  const downloadName = `bilet-${ticketLabel.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.png`

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-haspopup="dialog"
        aria-label={`${actionLabel}: ${ticketLabel}`}
        aria-busy={busy || undefined}
        className={`${variant === 'primary' ? 'btn-primary' : 'btn-secondary'} w-full`}
      >
        <FaQrcode className="h-4 w-4" aria-hidden="true" />
        {actionLabel}
      </button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {qrDataUrl && (
        <EntryView
          open={open}
          onClose={() => setOpen(false)}
          qrDataUrl={qrDataUrl}
          eventLabel={eventLabel}
          title={title}
          number={number}
          holder={holder}
          detail={detail}
          downloadName={downloadName}
        />
      )}
    </>
  )
}
