'use client'
import { use, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CertificateDesigner } from '@/components/system/certificates/CertificateDesigner'
import { useCertificateExport } from '@/components/system/certificates/useCertificateExport'
import { Button } from '@/components/ui/button'
import { useCertificateTemplates, useIssueCertificate } from '@/hooks/system/useCertificates'
import { isTemplateKey } from '@/lib/system/certificates/design'
import { newDraft, payloadOf, type CertificateDraft } from '@/lib/system/certificates/draft'
import { fileStem } from '@/lib/system/certificates/export'
import { useI18n } from '@/lib/system/i18n'

export default function NewCertificatePage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { t } = useI18n()
  const router = useRouter()
  const { template } = use(searchParams)
  const { data: saved, error } = useCertificateTemplates()
  const issue = useIssueCertificate()
  const { busy, run } = useCertificateExport()
  const svg = useRef<SVGSVGElement>(null)

  async function submit(draft: CertificateDraft) {
    try {
      const certificate = await issue.mutateAsync(payloadOf(draft))
      toast.success(t('certificates.designer.issued', { number: certificate.certificate_number }))
      router.push(`/certificates/${certificate.id}`)
    } catch (e) {
      toast.error(t('certificates.designer.failed', { reason: (e as Error).message }))
    }
  }

  if (error) return <p className="text-sm text-red-600">{error.message}</p>
  if (!saved) return <p className="text-sm opacity-60">{t('common.loading')}</p>

  return (
    <CertificateDesigner
      mode="issue" saved={saved} number={null} svgRef={svg}
      title={t('certificates.designer.newHeading')} description={t('certificates.designer.newSubheading')}
      initial={newDraft(isTemplateKey(template) ? template : 'mihrab', saved)}
      actions={({ draft, check }) => (
        <>
          <Button
            type="button" size="sm" variant="outline" disabled={busy !== null}
            onClick={() => { if (check(false)) void run('pdf', svg.current, draft.design.theme.font, fileStem(null, draft.design.content.studentName)) }}
          >
            {t(busy ? 'certificates.export.working' : 'certificates.designer.downloadOnly')}
          </Button>
          <Button type="button" size="sm" disabled={issue.isPending || issue.isSuccess} onClick={() => { if (check(true)) void submit(draft) }}>
            {t(issue.isPending ? 'certificates.designer.issuing' : 'certificates.designer.issue')}
          </Button>
        </>
      )}
    />
  )
}
