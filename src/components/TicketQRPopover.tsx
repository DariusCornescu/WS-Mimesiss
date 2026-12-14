'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { FaQrcode, FaTimes } from 'react-icons/fa'
import { BRAND } from '@/lib/brand'

interface TicketQRPopoverProps {
  ticketId: string
  ticketLabel: string
  /** Shown under the title, e.g. the workshops the ticket covers. */
  detail?: string
}

export default function TicketQRPopover({ ticketId, ticketLabel, detail }: TicketQRPopoverProps) {
  const [open, setOpen] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [generated, setGenerated] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  const handleOpen = async () => {
    setError('')
    if (!generated) {
      try {
        const url = `${window.location.origin}/ticket/${ticketId}`
        const dataUrl = await QRCode.toDataURL(url, {
          width: 280,
          margin: 2,
          color: { dark: BRAND.primaryDeep, light: '#FFFFFF' },
          errorCorrectionLevel: 'M',
        })
        setQrDataUrl(dataUrl)
        setGenerated(true)
      } catch (err) {
        console.error('Error generating ticket QR code:', err)
        setError('Nu am putut genera codul QR. Apasă din nou pentru a reîncerca.')
        return
      }
    }
    setOpen(true)
  }

  const handleClose = () => setOpen(false)

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={`Arată codul QR pentru ${ticketLabel}`}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <FaQrcode className="size-10" aria-hidden="true" />
      </button>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Cod QR ${ticketLabel}`}
            className="bg-card border border-border rounded-xl p-6 w-full max-w-xs shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-foreground text-sm">{ticketLabel}</h3>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Închide fereastra QR"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <FaTimes className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {detail && <p className="text-xs font-semibold text-accent">{detail}</p>}

            <div className="flex justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR cod bilet ${ticketLabel}`}
                  className="rounded-lg"
                  width={240}
                  height={240}
                />
              ) : (
                <div className="w-60 h-60 flex items-center justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-r-transparent" />
                </div>
              )}
            </div>

            <p className="text-xs text-center text-muted-foreground">
              Prezintă acest cod la intrare pentru validare.
            </p>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`bilet-${ticketLabel.replace(/\s+/g, '-')}.png`}
                className="block w-full text-center text-xs text-accent hover:underline"
              >
                Descarcă QR
              </a>
            )}
          </div>
        </div>
      )}
    </>
  )
}
