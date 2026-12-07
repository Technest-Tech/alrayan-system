import type { Metadata } from 'next'
import { Check, CircleCheckBig } from 'lucide-react'
import { buildMetadata } from '@/lib/seo'
import { breadcrumbSchema } from '@/lib/schema'
import { Container } from '@/components/layout/Container'
import { TeacherApplicationForm } from '@/components/conversion/TeacherApplicationForm'
import { getLocale } from '@/i18n/getLocale'
import { getT } from '@/i18n/getDictionary'
import { localizedHref } from '@/i18n/href'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = getT(locale)
  return buildMetadata({
    title: t('meta.joinUsTitle'),
    description: t('meta.joinUsDescription'),
    path: '/join-us',
    locale,
  })
}

const PERKS = ['joinUsPage.perk1', 'joinUsPage.perk2', 'joinUsPage.perk3', 'joinUsPage.perk4'] as const
const REQUIREMENTS = ['joinUsPage.requirement1', 'joinUsPage.requirement2', 'joinUsPage.requirement3'] as const

/** "Join us as a teacher" — the application form linked from the header. */
export default async function JoinUsPage() {
  const locale = await getLocale()
  const t = getT(locale)
  const crumbs = breadcrumbSchema([
    { name: t('nav.home'), href: localizedHref('/', locale) },
    { name: t('footer.joinUs'), href: localizedHref('/join-us', locale) },
  ])

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }}
      />

      {/* ── Hero ── */}
      <section
        className="relative overflow-hidden bg-primary pt-36 pb-14 sm:pt-40 lg:pt-44"
        aria-labelledby="join-heading"
      >
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 25% 75%, #C0A854 0%, transparent 50%), radial-gradient(circle at 75% 25%, #0E7C5A 0%, transparent 50%)',
          }}
          aria-hidden="true"
        />
        <Container className="relative text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-accent">
            {t('joinUsPage.eyebrow')}
          </p>
          <h1
            id="join-heading"
            className="heading-display mx-auto mb-6 max-w-3xl text-balance font-display text-white"
          >
            {t('joinUsPage.heading')}
          </h1>
          <p className="mx-auto max-w-2xl text-lg leading-relaxed text-white/70 sm:text-xl">
            {t('joinUsPage.subheading')}
          </p>
        </Container>
      </section>

      {/* ── Pitch + form ── */}
      <section className="bg-primary pb-24">
        <Container>
          <div
            className="relative rounded-[2rem] p-6 ring-1 ring-white/10 shadow-[0_30px_80px_rgba(0,0,0,0.45)] sm:p-10 lg:p-12"
            style={{ background: 'linear-gradient(135deg, #0a2f2d 0%, #072221 60%, #061e1d 100%)' }}
          >
            <span
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent"
              aria-hidden="true"
            />

            <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
              {/* Left: why + what we look for. Sticky against the window, so no
                  ancestor up to the page may clip its overflow. */}
              <div className="lg:sticky lg:top-32 lg:self-start">
                <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
                  {t('joinUsPage.perksTitle')}
                </h2>
                <ul className="mt-6 space-y-3.5">
                  {PERKS.map((key) => (
                    <li key={key} className="flex items-start gap-3 text-[15px] text-white/85">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-teal-500/90">
                        <Check className="size-3 text-white" strokeWidth={3} aria-hidden="true" />
                      </span>
                      {t(key)}
                    </li>
                  ))}
                </ul>

                <h2 className="mt-10 font-display text-xl font-bold text-white">
                  {t('joinUsPage.requirementsTitle')}
                </h2>
                <ul className="mt-5 space-y-3">
                  {REQUIREMENTS.map((key) => (
                    <li key={key} className="flex items-start gap-3 text-sm leading-relaxed text-white/70">
                      <CircleCheckBig className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                      {t(key)}
                    </li>
                  ))}
                </ul>

                <p
                  className="mt-10 font-arabic text-2xl text-accent"
                  dir="rtl"
                  lang="ar"
                  aria-hidden="true"
                >
                  خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ
                </p>
                <p className="mt-2 text-sm italic text-white/50">{t('coursesIndex.hadith')}</p>
              </div>

              {/* Right: the application */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
                <h2 className="text-xl font-semibold text-white">{t('joinUsPage.formTitle')}</h2>
                <p className="mb-6 mt-1.5 text-sm text-white/55">{t('joinUsPage.formSub')}</p>
                <TeacherApplicationForm />
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}
