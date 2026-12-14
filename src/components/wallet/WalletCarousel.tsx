'use client'

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa'

interface WalletCarouselProps {
  /** Accessible name of the carousel, e.g. "Biletele tale". */
  label: string
  /** Noun for one slide in the position text, e.g. "Bilet". */
  itemNoun?: string
  children: ReactNode
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Horizontal scroll-snap carousel for passes. Swiping is native scrolling;
 * the previous/next buttons and the position text ("2 din 3") keep it usable
 * with a keyboard, a mouse and a screen reader.
 */
export default function WalletCarousel({ label, itemNoun = 'Bilet', children }: WalletCarouselProps) {
  const slides = Children.toArray(children)
  const count = slides.length
  const trackRef = useRef<HTMLDivElement>(null)
  const slideRefs = useRef<(HTMLDivElement | null)[]>([])
  const [index, setIndex] = useState(0)

  const syncFromScroll = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    let closest = 0
    let distance = Number.POSITIVE_INFINITY
    slideRefs.current.forEach((slide, i) => {
      if (!slide) return
      const d = Math.abs(slide.offsetLeft - track.scrollLeft)
      if (d < distance) { distance = d; closest = i }
    })
    setIndex(closest)
  }, [])

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(syncFromScroll)
    }
    track.addEventListener('scroll', onScroll, { passive: true })
    return () => { track.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame) }
  }, [syncFromScroll])

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(count - 1, next))
    const track = trackRef.current
    const slide = slideRefs.current[target]
    setIndex(target)
    if (track && slide && typeof track.scrollTo === 'function') {
      track.scrollTo({ left: slide.offsetLeft, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    }
  }

  // The track is `relative`, so a slide's offsetLeft is its scroll position.
  return (
    <section aria-roledescription="carusel" aria-label={label} className="space-y-3">
      <div
        ref={trackRef}
        data-wallet-track=""
        className="relative -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-1 pb-1 motion-safe:scroll-smooth"
      >
        {slides.map((slide, i) => (
          <div
            key={i}
            ref={node => { slideRefs.current[i] = node }}
            role="group"
            aria-roledescription="slide"
            aria-label={`${itemNoun} ${i + 1} din ${count}`}
            data-active={i === index ? '' : undefined}
            onFocusCapture={() => setIndex(i)}
            className="w-[88%] max-w-[26rem] shrink-0 snap-start"
          >
            {slide}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="btn-icon text-muted-foreground aria-disabled:cursor-default aria-disabled:opacity-40"
          onClick={() => goTo(index - 1)}
          aria-disabled={index === 0 || undefined}
          aria-label="Biletul anterior"
        >
          <FaChevronLeft aria-hidden="true" />
        </button>
        <p className="text-sm font-medium tabular-nums text-muted-foreground" aria-live="polite" aria-atomic="true">
          {itemNoun} {index + 1} din {count}
        </p>
        <button
          type="button"
          className="btn-icon text-muted-foreground aria-disabled:cursor-default aria-disabled:opacity-40"
          onClick={() => goTo(index + 1)}
          aria-disabled={index === count - 1 || undefined}
          aria-label="Biletul următor"
        >
          <FaChevronRight aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
