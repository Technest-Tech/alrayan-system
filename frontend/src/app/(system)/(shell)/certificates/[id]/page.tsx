'use client'
import { use, useRef } from 'react'
import Link from 'next/link'
import { Download, ImageDown, Pencil, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { CertificateArt } from '@/components/system/certificates/CertificateArt'
import { CARD_STYLE } from '@/components/system/certificates/fields'
import { CertificateStatus } from '@/components/system/certificates/IssuedCertificates'
import { useCertificateExport, type ExportKind } from '@/components/system/certificates/useCertificateExport'
import { useConfirm } from '@/components/system/primitives/ConfirmDialog'
import { PageHeader } from '@/components/system/primitives/PageHeader'
import { useSystemUser } from '@/components/system/shell/SystemShell'
import { Button, buttonVariants } from '@/components/ui/button'
import { useCertificate, useRevokeCertificate } from '@/hooks/system/useCertificates'
import { ApiError } from '@/lib/system/api'
import { formatDay } from '@/lib/system/certificates/design'
import { draftOf } from '@/lib/system/certificates/draft'
import { fileStem } from '@/lib/system/certificates/export'
import { useI18n } from '@/lib/system/i18n'
import { can } from '@/lib/system/permissions'
import { cn } from '@/lib/utils'
import type { Certificate } from '@/types/system/certificate'

const EXPORTS: { kind: ExportKind; icon: typeof Download }[] = [
  { kind: 'pdf', icon: Download },
  { kind: 'image', icon: ImageDown },
  { kind: 'print', icon: Printer },
]

export default function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useI18n()
  const { id } = use(params)
  const { data: certificate, error } = useCertificate(id)

  if (error) {
    const missing = error instanceof ApiError && error.status === 404
    return <p className="text-sm text-red-600">{missing ? t('certificates.detail.notFound') : t('certificates.detail.loadError', { reason: error.message })}</p>
  }
  if (!certificate) return <p className="text-sm opacity-60">{t('common.loading')}</p>
  return <CertificateView certificate={certificate} />
}

function CertificateView({ certificate }: { certificate: Certificate }) {
  const { t, locale } = useI18n()
  const user = useSystemUser()
  const confirm = useConfirm()
  const revoke = useRevokeCertificate(certificate.id)
  const { busy, run } = useCertificateExport()
  const svg = useRef<SVGSVGElement>(null)

  const { template, design, issuedOn } = draftOf(certificate)
  const number = certificate.certificate_number
  const name = design.content.studentName

  async function askToRevoke() {
    const sure = await confirm({
      title: t('certificates.detail.revokeTitle', { number }),
      description: t('certificates.detail.revokeDescription'),
      confirmLabel: t('certificates.detail.revokeConfirm'),
      variant: 'danger',
    })
    if (!sure) return
    try {
      await revoke.mutateAsync()
      toast.success(t('certificates.detail.revoked', { number }))
    } catch (e) {
      toast.error(t('certificates.designer.failed', { reason: (e as Error).message }))
    }
  }

  const details: [string, string][] = [
    [t('certificates.detail.student'), certificate.student?.name ?? '—'],
    [t('certificates.table.title'), certificate.title],
    [t('certificates.table.type'), t(`certificates.types.${certificate.type}`)],
    [t('common.course'), certificate.course?.name ?? '—'],
    [t('common.teacher'), certificate.teacher?.name ?? '—'],
    [t('certificates.detail.issuedOn'), formatDay(issuedOn, locale)],
    [t('certificates.detail.issuedBy'), certificate.issued_by ?? t('certificates.detail.system')],
  ]

  return (
    <>
      <PageHeader
        title={name || number} description={number}
        actions={!certificate.is_revoked && user && can(user, 'certificates.issue') && (
          <Link href={`/certificates/${certificate.id}/edit`} className={cn(buttonVariants({ size: 'sm', variant: 'outline' }))}>
            <Pencil className="size-4" /> {t('certificates.detail.edit')}
          </Link>
        )}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className={certificate.is_revoked ? 'opacity-50 grayscale' : undefined}>
          <div className="overflow-hidden rounded-lg shadow-[0_2px_24px_rgb(11_31_58/0.14)]">
            <CertificateArt ref={svg} template={template} design={design} issuedOn={issuedOn} number={number} label={`${number} ${name}`} />
          </div>
        </div>

        <div className="space-y-5">
          {certificate.is_revoked ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
              {t('certificates.detail.revokedNote', { date: formatDay((certificate.revoked_at ?? '').slice(0, 10), locale) })}
            </p>
          ) : (
            <div className="grid gap-2">
              {EXPORTS.map(({ kind, icon: Icon }, i) => (
                <Button
                  key={kind} type="button" size="sm" variant={i === 0 ? 'default' : 'outline'} disabled={busy !== null}
                  onClick={() => run(kind, svg.current, design.theme.font, fileStem(number, name))}
                >
                  <Icon className="size-4" /> {t(busy === kind ? 'certificates.export.working' : `certificates.export.${kind}`)}
                </Button>
              ))}
            </div>
          )}

          <dl className="space-y-3 rounded-2xl p-5 text-sm" style={CARD_STYLE}>
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs opacity-60">{label}</dt>
                <dd className="mt-0.5">{value}</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs opacity-60">{t('common.status')}</dt>
              <dd className="mt-1"><CertificateStatus certificate={certificate} /></dd>
            </div>
          </dl>

          {/* Revoking is kept to administrators by the API. */}
          {!certificate.is_revoked && user?.role === 'admin' && (
            <button
              type="button" onClick={askToRevoke} disabled={revoke.isPending}
              className="cursor-pointer text-sm text-red-700 underline underline-offset-4 disabled:opacity-50"
            >
              {t(revoke.isPending ? 'certificates.detail.revoking' : 'certificates.detail.revoke')}
            </button>
          )}
        </div>
      </div>
    </>
  )
}
