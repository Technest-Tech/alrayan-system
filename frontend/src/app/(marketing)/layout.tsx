import { Suspense } from 'react'
import { Navbar } from '@/components/layout/Navbar'
import { Footer } from '@/components/layout/Footer'
import { WhatsAppButton } from '@/components/layout/WhatsAppButton'
import { VisitTracker } from '@/components/analytics/VisitTracker'
import { ConsentManager } from '@/components/consent/ConsentManager'
import { MarketingI18nProvider } from '@/i18n/MarketingI18nProvider'
import { showTestimonialsLink } from '@/content/testimonialsApi'
import { getLocale } from '@/i18n/getLocale'

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await getLocale()
  return (
    <MarketingI18nProvider locale={locale}>
      <Navbar showTestimonials={await showTestimonialsLink(locale)} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
      <WhatsAppButton />
      {/* Cookie banner + ad/analytics trackers — nothing loads before consent. */}
      <ConsentManager />
      {/* Renders nothing — records the page view for the admin traffic report.
          Suspense keeps the rest of the layout prerendered. */}
      <Suspense fallback={null}>
        <VisitTracker locale={locale} />
      </Suspense>
    </MarketingI18nProvider>
  )
}
