import type { Metadata } from 'next'
import { MessageCircleHeart } from 'lucide-react'
import { buildMetadata } from '@/lib/seo'
import { breadcrumbSchema } from '@/lib/schema'
import { cn } from '@/lib/utils'
import { Container } from '@/components/layout/Container'
import { LinkButton } from '@/components/ui/link-button'
import { VideoCard } from '@/components/testimonials/VideoCard'
import { ScreenshotGallery } from '@/components/testimonials/ScreenshotGallery'
import { fetchTestimonials, hasTestimonials } from '@/content/testimonialsApi'
import { whatsappLink } from '@/config/site'
import { getLocale } from '@/i18n/getLocale'
import { getT } from '@/i18n/getDictionary'
import { localizedHref } from '@/i18n/href'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = getT(locale)
  const testimonials = await fetchTestimonials(locale)
  return buildMetadata({
    title: t('meta.testimonialsTitle'),
    description: t('meta.testimonialsDescription'),
    path: '/testimonials',
    locale,
    // An empty page has no business in search results until the first one is added.
    noIndex: testimonials !== null && !hasTestimonials(testimonials),
  })
}

/** What students say: their videos, then screenshots of their messages. */
export default async function TestimonialsPage() {
  const locale = await getLocale()
  const t = getT(locale)
  const { videos, screenshots } = (await fetchTestimonials(locale)) ?? { videos: [], screenshots: [] }
  // Upright and landscape videos cannot share a row without one dwarfing the
  // other, so each shape gets its own, led by whichever staff put first.
  const videoRows = [videos.filter((v) => !v.portrait), videos.filter((v) => v.portrait)]
    .filter((row) => row.length > 0)
    .sort((a, b) => videos.indexOf(a[0]) - videos.indexOf(b[0]))
  const crumbs = breadcrumbSchema([
    { name: t('nav.home'), href: localizedHref('/', locale) },
    { name: t('nav.testimonials'), href: localizedHref('/testimonials', locale) },
  ])

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }}
      />

      {/* ── Hero ── */}
      <section
        className="relative overflow-hidden bg-primary pt-32 pb-14 sm:pt-40 sm:pb-16"
        aria-labelledby="testimonials-page-heading"
      >
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 80%, #C0A854 0%, transparent 50%), radial-gradient(circle at 80% 20%, #0E7C5A 0%, transparent 50%)',
          }}
          aria-hidden="true"
        />
        <Container className="relative text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-accent">
            {t('testimonialsPage.eyebrow')}
          </p>
          <h1
            id="testimonials-page-heading"
            className="heading-display mx-auto mb-6 max-w-4xl text-balance font-display text-white"
          >
            {t('testimonialsPage.heading')}
          </h1>
          <p className="mx-auto max-w-2xl text-lg leading-relaxed text-white/70 sm:text-xl">
            {t('testimonialsPage.subheading')}
          </p>
        </Container>
      </section>

      {/* ── Videos ── */}
      {videos.length > 0 && (
        <section className="bg-navy-deep py-14 md:py-20" aria-labelledby="testimonial-videos-heading">
          <Container>
            <h2 id="testimonial-videos-heading" className="heading-xl mb-10 text-center font-heading text-white">
              {t('testimonialsPage.videosHeading')}
            </h2>
            <div className="space-y-8">
              {videoRows.map((row) => (
                <ul
                  key={row[0].id}
                  role="list"
                  className={cn(
                    'flex flex-wrap items-start justify-center',
                    row[0].portrait
                      ? 'gap-4 [&>li]:w-[calc(50%-8px)] md:[&>li]:w-[calc(33.333%-11px)] lg:[&>li]:w-[calc(25%-12px)]'
                      : 'gap-5 [&>li]:w-full sm:[&>li]:w-[calc(50%-10px)] lg:[&>li]:w-[calc(33.333%-14px)]',
                  )}
                >
                  {row.map((video) => (
                    <li key={video.id}>
                      <VideoCard video={video} />
                    </li>
                  ))}
                </ul>
              ))}
            </div>
            <p className="mt-8 text-center text-sm text-white/60">{t('testimonialsPage.youtubeNote')}</p>
          </Container>
        </section>
      )}

      {/* ── Messages ── */}
      {screenshots.length > 0 && (
        <section className="bg-navy-soft py-14 md:py-20" aria-labelledby="testimonial-messages-heading">
          <Container>
            <h2 id="testimonial-messages-heading" className="heading-xl mb-10 text-center font-heading text-white">
              {t('testimonialsPage.messagesHeading')}
            </h2>
            <ScreenshotGallery items={screenshots} />
          </Container>
        </section>
      )}

      {/* Also what shows when the API cannot be reached. */}
      {videos.length + screenshots.length === 0 && (
        <section className="bg-navy-deep py-14 md:py-20">
          <Container>
            <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
              <MessageCircleHeart className="mx-auto mb-4 size-8 text-accent" aria-hidden="true" />
              <p className="leading-relaxed text-white/70">{t('testimonialsPage.empty')}</p>
            </div>
          </Container>
        </section>
      )}

      {/* ── CTA ── */}
      <section className="bg-primary py-16 md:py-20" aria-labelledby="testimonials-cta-heading">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="testimonials-cta-heading" className="heading-xl mb-4 font-display text-white">
              {t('testimonialsPage.ctaHeading')}
            </h2>
            <p className="mb-10 text-lg text-white/70">{t('testimonialsPage.ctaSubheading')}</p>
            <div className="flex flex-wrap justify-center gap-4">
              <LinkButton href={localizedHref('/contact', locale)} size="lg" variant="gold">
                {t('nav.bookFreeTrial')}
              </LinkButton>
              <a
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-14 items-center gap-2.5 rounded-xl border border-white/30 px-7 font-medium text-white transition-colors hover:border-accent hover:text-accent"
              >
                {t('nav.chatWhatsapp')}
              </a>
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}
