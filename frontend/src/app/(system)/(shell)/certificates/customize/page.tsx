'use client'
import { use } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CertificateDesigner } from '@/components/system/certificates/CertificateDesigner'
import { useConfirm } from '@/components/system/primitives/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { useCertificateTemplates, useResetCertificateTemplate, useSaveCertificateTemplate } from '@/hooks/system/useCertificates'
import { isTemplateKey, type TemplateKey } from '@/lib/system/certificates/design'
import { newDraft, templateOf, type CertificateDraft } from '@/lib/system/certificates/draft'
import { useI18n } from '@/lib/system/i18n'

export default function CustomizeTemplatePage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { t } = useI18n()
  const router = useRouter()
  const confirm = useConfirm()
  const params = use(searchParams)
  const template: TemplateKey = isTemplateKey(params.template) ? params.template : 'mihrab'
  const name = t(`certificates.templates.${template}.name`)
  const { data: saved, error } = useCertificateTemplates()
  const save = useSaveCertificateTemplate()
  const reset = useResetCertificateTemplate()

  async function attempt(action: Promise<unknown>, done: string) {
    try {
      await action
      toast.success(done)
      router.push('/certificates')
    } catch (e) {
      toast.error(t('certificates.designer.failed', { reason: (e as Error).message }))
    }
  }

  function submit(draft: CertificateDraft) {
    return attempt(save.mutateAsync({ template, design: templateOf(draft) }), t('certificates.designer.templateSaved', { template: name }))
  }

  async function restore() {
    const sure = await confirm({
      title: t('certificates.designer.resetTitle', { template: name }),
      description: t('certificates.designer.resetDescription'),
      confirmLabel: t('certificates.designer.resetConfirm'),
      variant: 'danger',
    })
    if (sure) await attempt(reset.mutateAsync(template), t('certificates.designer.resetDone', { template: name }))
  }

  if (error) return <p className="text-sm text-red-600">{error.message}</p>
  if (!saved) return <p className="text-sm opacity-60">{t('common.loading')}</p>

  const working = save.isPending || reset.isPending
  return (
    <CertificateDesigner
      key={template} mode="template" saved={saved} number="CRT-2026-00012" initial={newDraft(template, saved)}
      title={t('certificates.designer.customizeHeading', { template: name })}
      description={t('certificates.designer.customizeSubheading')}
      actions={({ draft }) => (
        <>
          {saved[template] && (
            <Button type="button" size="sm" variant="outline" disabled={working} onClick={restore}>
              {t('certificates.designer.reset')}
            </Button>
          )}
          <Button type="button" size="sm" disabled={working} onClick={() => submit(draft)}>
            {t('certificates.designer.saveTemplate')}
          </Button>
        </>
      )}
    />
  )
}
