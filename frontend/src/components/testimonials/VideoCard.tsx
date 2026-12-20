'use client'

import { useState } from 'react'
import Image from 'next/image'
import { Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n/MarketingI18nProvider'
import type { StudentVideo } from '@/content/testimonialsApi'

/**
 * A student's video. Only its thumbnail is shown, served through our own image
 * optimiser; YouTube itself is contacted when the visitor presses play.
 */
export function VideoCard({ video }: { video: StudentVideo }) {
  const [playing, setPlaying] = useState(false)
  const { t, locale } = useT()
  const label = video.name
    ? t('testimonialsPage.playNamed', { name: video.name })
    : t('testimonialsPage.play')

  return (
    <figure className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <div className={cn('relative bg-black', video.portrait ? 'aspect-[9/16]' : 'aspect-video')}>
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&rel=0&playsinline=1&hl=${locale}`}
            title={label}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            // YouTube refuses to play an embed that does not say which site it is on.
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={label}
            className="group absolute inset-0 size-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <Image
              src={`https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`}
              alt=""
              fill
              sizes={video.portrait
                ? '(max-width: 768px) 50vw, 25vw'
                : '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'}
              className="object-cover"
            />
            <span className="absolute inset-0 bg-black/20 transition-colors group-hover:bg-black/10" aria-hidden="true" />
            <span
              className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-primary shadow-[0_8px_30px_rgba(0,0,0,0.45)] transition-transform group-hover:scale-110 sm:size-16"
              aria-hidden="true"
            >
              <Play className="ml-0.5 size-6 fill-current sm:size-7" />
            </span>
          </button>
        )}
      </div>

      {(video.name || video.caption) && (
        <figcaption className="p-4">
          {video.name && <p className="font-heading text-lg font-bold text-white">{video.name}</p>}
          {video.caption && <p className="mt-1 text-[15px] leading-relaxed text-white/75">{video.caption}</p>}
        </figcaption>
      )}
    </figure>
  )
}
