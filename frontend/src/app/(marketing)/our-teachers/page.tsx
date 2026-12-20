import type { Metadata } from 'next'
import { Users } from 'lucide-react'
import { buildMetadata } from '@/lib/seo'
import { breadcrumbSchema } from '@/lib/schema'
import { Container } from '@/components/layout/Container'
import { LinkButton } from '@/components/ui/link-button'
import { TeacherCard } from '@/components/teachers/TeacherCard'
import { fetchTeachers } from '@/content/teachersApi'
import { whatsappLink } from '@/config/site'
import { getLocale } from '@/i18n/getLocale'
import { getT } from '@/i18n/getDictionary'
import { localizedHref } from '@/i18n/href'

/**
 * Rendered per request, like the profiles: the list is whatever the academy has
 * published in Site → Teachers, so a new teacher shows up without a deploy.
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = getT(locale)
  return buildMetadata({
    title: t('meta.teachersTitle'),
    description: t('meta.teachersDescription'),
    path: '/our-teachers',
    locale,
  })
}

export default async function TeachersPage() {
  const locale = await getLocale()
  const t = getT(locale)
  const teachers = await fetchTeachers(locale)
  const crumbs = breadcrumbSchema([
    { name: t('nav.home'), href: localizedHref('/', locale) },
    { name: t('nav.teachers'), href: localizedHref('/our-teachers', locale) },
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
        aria-labelledby="teachers-index-heading"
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
            {t('teachersIndex.eyebrow')}
          </p>
          <h1
            id="teachers-index-heading"
            className="heading-display mx-auto mb-6 max-w-4xl text-balance font-display text-white"
          >
            {t('teachersIndex.heading')}
          </h1>
          <p className="mx-auto max-w-2xl text-lg leading-relaxed text-white/70 sm:text-xl">
            {t('teachersIndex.subheading')}
          </p>
        </Container>
      </section>

      {/* ── All teachers ── the cards are drawn for a dark surface */}
      <section className="bg-navy-deep py-14 md:py-20" aria-labelledby="teachers-list-heading">
        <Container>
          <h2 id="teachers-list-heading" className="sr-only">{t('teachersIndex.listLabel')}</h2>
          {teachers.length > 0 ? (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" role="list">
              {teachers.map((teacher) => (
                <li key={teacher.id} className="[&>a]:h-full">
                  <TeacherCard t={teacher} locale={locale} />
                </li>
              ))}
            </ul>
          ) : (
            // Also what shows when the API cannot be reached, so it must not
            // claim the academy has no teachers.
            <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
              <Users className="mx-auto mb-4 size-8 text-accent" aria-hidden="true" />
              <p className="leading-relaxed text-white/70">{t('teachersIndex.empty')}</p>
            </div>
          )}
        </Container>
      </section>

      {/* ── CTA ── */}
      <section className="bg-primary py-16 md:py-20" aria-labelledby="teachers-cta-heading">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="teachers-cta-heading" className="heading-xl mb-4 font-display text-white">
              {t('teachersIndex.ctaHeading')}
            </h2>
            <p className="mb-10 text-lg text-white/70">{t('teachersIndex.ctaSubheading')}</p>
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
