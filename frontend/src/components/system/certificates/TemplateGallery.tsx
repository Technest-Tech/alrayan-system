'use client'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { useCertificateTemplates } from '@/hooks/system/useCertificates'
import { SAMPLES, TEMPLATE_KEYS, readDesign } from '@/lib/system/certificates/design'
import { today, withPlaceholders } from '@/lib/system/certificates/draft'
import { useI18n } from '@/lib/system/i18n'
import { cn } from '@/lib/utils'
import { CertificateArt } from './CertificateArt'
import { CARD_STYLE } from './fields'

/** The three templates as the academy has set them up, drawn live. */
export function TemplateGallery({ canIssue }: { canIssue: boolean }) {
  const { t } = useI18n()
  const { data: saved, isPending, error } = useCertificateTemplates()

  return (
    <section aria-labelledby="certificate-templates">
      <h2 id="certificate-templates" className="text-base font-semibold">{t('certificates.templates.heading')}</h2>
      {canIssue && <p className="mt-0.5 text-sm opacity-60">{t('certificates.templates.hint')}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error.message}</p>}

      <ul className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {TEMPLATE_KEYS.map((key) => {
          const design = readDesign(key, saved?.[key])
          const name = t(`certificates.templates.${key}.name`)
          return (
            <li key={key} className="flex flex-col overflow-hidden rounded-2xl" style={CARD_STYLE}>
              {/* A4 proportions are held while the academy's version loads. */}
              <div className="aspect-[1188/840] border-b border-[rgb(var(--border-default))]" style={{ background: 'rgb(var(--surface-card-2))' }}>
                {!isPending && (
                  <CertificateArt
                    template={key} design={withPlaceholders(design, SAMPLES[design.language])}
                    issuedOn={today()} number="CRT-2026-00012" label={name}
                  />
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{name}</h3>
                  {saved?.[key] && <span className="text-xs text-[rgb(var(--status-success))]">{t('certificates.templates.customized')}</span>}
                </div>
                <p className="mt-1 flex-1 text-sm opacity-60">{t(`certificates.templates.${key}.desc`)}</p>
                {canIssue && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={`/certificates/new?template=${key}`} className={cn(buttonVariants({ size: 'sm' }), 'flex-1')}>
                      {t('certificates.templates.use')}
                    </Link>
                    <Link href={`/certificates/customize?template=${key}`} className={cn(buttonVariants({ size: 'sm', variant: 'outline' }))}>
                      {t('certificates.templates.customize')}
                    </Link>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
