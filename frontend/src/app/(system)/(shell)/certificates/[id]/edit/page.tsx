'use client'
import { use } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CertificateDesigner } from '@/components/system/certificates/CertificateDesigner'
import { Button } from '@/components/ui/button'
import { useCertificate, useCertificateTemplates, useUpdateCertificate } from '@/hooks/system/useCertificates'
import { draftOf, payloadOf, type CertificateDraft } from '@/lib/system/certificates/draft'
import { useI18n } from '@/lib/system/i18n'

export default function EditCertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useI18n()
  const router = useRouter()
  const { id } = use(params)
  const { data: certificate, error } = useCertificate(id)
  const { data: saved, error: templatesError } = useCertificateTemplates()
  const update = useUpdateCertificate(id)

  async function submit(draft: CertificateDraft) {
    try {
      // The certificate belongs to its student: that never changes after issuing.
      await update.mutateAsync({ ...payloadOf(draft), student_id: undefined })
      toast.success(t('certificates.designer.saved'))
      router.push(`/certificates/${id}`)
    } catch (e) {
      toast.error(t('certificates.designer.failed', { reason: (e as Error).message }))
    }
  }

  const problem = error ?? templatesError
  if (problem) return <p className="text-sm text-red-600">{t('certificates.detail.loadError', { reason: problem.message })}</p>
  if (!certificate || !saved) return <p className="text-sm opacity-60">{t('common.loading')}</p>

  return (
    <CertificateDesigner
      mode="edit" saved={saved} number={certificate.certificate_number} initial={draftOf(certificate)}
      title={t('certificates.designer.editHeading', { number: certificate.certificate_number })}
      description={t('certificates.designer.editSubheading')}
      actions={({ draft, check }) => (
        <>
          <Button type="button" size="sm" variant="outline" onClick={() => router.push(`/certificates/${id}`)}>{t('common.cancel')}</Button>
          <Button type="button" size="sm" disabled={update.isPending} onClick={() => { if (check(false)) void submit(draft) }}>
            {t('certificates.designer.saveChanges')}
          </Button>
        </>
      )}
    />
  )
}
