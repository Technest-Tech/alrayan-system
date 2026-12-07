'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Star } from 'lucide-react'
import type { TeacherReview } from '@/content/teachers'
import { useT } from '@/i18n/MarketingI18nProvider'
import { cn } from '@/lib/utils'

/** Up to this many reviews sit still; past it the list scrolls on its own. */
const STILL_UP_TO = 3

/** Scroll speed of the moving list. Slow enough to read a line as it passes. */
const PIXELS_PER_SECOND = 26

/** Top and bottom fade, so cards slide in and out instead of being cut. */
const FADE_MASK =
  'linear-gradient(to bottom, transparent, #000 2rem, #000 calc(100% - 3rem), transparent)'

function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <span className="flex" aria-label={label}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`size-3.5 ${i < Math.round(rating) ? 'fill-accent text-accent' : 'text-white/25'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

function ReviewCard({ review }: { review: TeacherReview }) {
  const { t } = useT()
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <div className="flex items-center gap-3">
        <div
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-secondary to-accent text-sm font-semibold text-white"
          aria-hidden="true"
        >
          {review.author.charAt(0)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-white">{review.author}</span>
          <Stars rating={review.rating} label={t('common.ratingAria', { rating: review.rating })} />
        </div>
      </div>
      <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-white/65">{review.text}</p>
    </div>
  )
}

/**
 * The reviews on a teacher's page. A short list renders still; a longer one
 * scrolls upwards on its own in an endless loop, so a well-reviewed teacher
 * shows all of their reviews without pushing the rest of the page down.
 *
 * The loop is two copies of the list stacked and moved up by exactly one copy,
 * so the seam never shows. The second copy is hidden from screen readers, which
 * read the first one as a normal list. The motion stops on hover, while
 * something inside has focus, with the pause button, and entirely for visitors
 * who ask their system for reduced motion — they get a plain scrollable list.
 */
export function TeacherReviewList({ reviews }: { reviews: TeacherReview[] }) {
  const { t } = useT()
  const [paused, setPaused] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const firstCopy = useRef<HTMLUListElement>(null)
  // A rough first guess until the list has been measured in the browser.
  const [duration, setDuration] = useState(reviews.length * 5)
  // A handful of short reviews can be shorter than the box; looping those
  // would leave an empty gap at the end of every turn, so they stay still.
  const [fits, setFits] = useState(false)

  const longList = reviews.length > STILL_UP_TO

  // The time one loop takes follows the real height of the list, so the speed
  // is the same on a phone (taller cards) as on a wide screen.
  useEffect(() => {
    const list = firstCopy.current
    if (!longList || !list) return
    const measure = () => {
      const height = list.getBoundingClientRect().height
      if (height <= 0) return
      setFits(height <= (box.current?.clientHeight ?? 0))
      setDuration(Math.max(20, Math.round(height / PIXELS_PER_SECOND)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [longList])

  if (!longList) {
    return (
      <ul className="space-y-3">
        {reviews.map((r) => (
          <li key={r.id}>
            <ReviewCard review={r} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="relative">
      <div
        ref={box}
        className={cn(
          'group max-h-[28rem] overflow-hidden',
          !fits && 'h-[28rem] motion-reduce:overflow-y-auto motion-reduce:pr-2 motion-reduce:[scrollbar-width:thin]',
        )}
        style={fits ? undefined : { maskImage: FADE_MASK, WebkitMaskImage: FADE_MASK }}
      >
        <div
          className={cn(
            !fits && 'animate-marquee-up motion-reduce:animate-none',
            'group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]',
            paused && '[animation-play-state:paused]',
          )}
          style={fits ? undefined : { animationDuration: `${duration}s` }}
        >
          {/* Bottom padding on each card rather than a gap between them, so one
              copy is exactly half of the strip and the loop lands seamlessly. */}
          <ul ref={firstCopy}>
            {reviews.map((r) => (
              <li key={r.id} className="pb-3">
                <ReviewCard review={r} />
              </li>
            ))}
          </ul>
          <ul aria-hidden="true" className={cn('motion-reduce:hidden', fits && 'hidden')}>
            {reviews.map((r) => (
              <li key={`loop-${r.id}`} className="pb-3">
                <ReviewCard review={r} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label={paused ? t('teacherPage.playReviews') : t('teacherPage.pauseReviews')}
        title={paused ? t('teacherPage.playReviews') : t('teacherPage.pauseReviews')}
        className={cn(
          'absolute bottom-1 right-1 flex size-9 items-center justify-center rounded-full border border-white/15 bg-primary/80 text-white/75 backdrop-blur transition-colors hover:border-accent hover:text-accent motion-reduce:hidden',
          fits && 'hidden',
        )}
      >
        {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
      </button>
    </div>
  )
}
