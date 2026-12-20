'use client'

import { useState } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useT } from '@/i18n/MarketingI18nProvider'
import type { StudentScreenshot } from '@/content/testimonialsApi'

/** Beyond this, a long scrolled conversation is cut on its card; opening it shows it all. */
const TALLEST = 9 / 20

const ROUND_BUTTON =
  'flex size-11 items-center justify-center rounded-full border border-white/20 bg-primary/80 text-white transition-colors hover:bg-accent hover:text-primary'

/** Screenshots of students' messages. Each opens at full size, with arrows to the next. */
export function ScreenshotGallery({ items }: { items: StudentScreenshot[] }) {
  const [open, setOpen] = useState(false)
  // Kept after closing, so the picture does not vanish during the closing animation.
  const [index, setIndex] = useState(0)
  const { t } = useT()
  const current = items[index]

  const alt = (item: StudentScreenshot) =>
    item.name
      ? t('testimonialsPage.screenshotAltNamed', { name: item.name })
      : t('testimonialsPage.screenshotAlt')
  const step = (by: number) => setIndex((i) => (i + by + items.length) % items.length)

  return (
    <>
      <ul
        role="list"
        className={cn(
          // Columns fill top to bottom, so a handful would sit against the left edge.
          items.length < 4
            ? 'flex flex-wrap items-start justify-center gap-4 [&>li]:w-[calc(50%-8px)] md:[&>li]:w-[calc(33.333%-11px)] lg:[&>li]:w-[calc(25%-12px)]'
            : 'columns-2 gap-4 md:columns-3 lg:columns-4 [&>li]:mb-4',
        )}
      >
        {items.map((item, i) => (
          <li key={item.id} className="break-inside-avoid">
            <figure className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] md:rounded-2xl">
              <button
                type="button"
                onClick={() => { setIndex(i); setOpen(true) }}
                aria-label={`${t('testimonialsPage.enlarge')}: ${alt(item)}`}
                className="group relative block w-full cursor-zoom-in overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                style={{ aspectRatio: Math.max(item.width / item.height, TALLEST) }}
              >
                <Image
                  src={item.src}
                  alt={alt(item)}
                  fill
                  sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
                />
              </button>
              {(item.name || item.caption) && (
                <figcaption className="p-3.5">
                  {item.name && <p className="font-semibold text-white">{item.name}</p>}
                  {item.caption && <p className="mt-0.5 text-sm leading-relaxed text-white/75">{item.caption}</p>}
                </figcaption>
              )}
            </figure>
          </li>
        ))}
      </ul>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') step(-1)
            if (e.key === 'ArrowRight') step(1)
          }}
          className="max-w-[min(30rem,calc(100%-2rem))] bg-navy-deep p-3 ring-white/15 sm:max-w-[30rem]"
        >
          <DialogTitle className="sr-only">{current && alt(current)}</DialogTitle>
          {current && (
            <div key={current.id} className="max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-lg">
              <Image
                src={current.src}
                alt={alt(current)}
                width={current.width}
                height={current.height}
                sizes="(max-width: 512px) 100vw, 480px"
                className="h-auto w-full"
              />
            </div>
          )}
          <div className="flex items-center justify-center gap-3">
            {items.length > 1 && (
              <button type="button" onClick={() => step(-1)} aria-label={t('testimonialsPage.previous')} className={ROUND_BUTTON}>
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
            )}
            <DialogClose aria-label={t('testimonialsPage.close')} className={ROUND_BUTTON}>
              <X className="size-5" aria-hidden="true" />
            </DialogClose>
            {items.length > 1 && (
              <button type="button" onClick={() => step(1)} aria-label={t('testimonialsPage.next')} className={ROUND_BUTTON}>
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
