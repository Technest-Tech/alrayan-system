'use client'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { IssuedCertificates } from '@/components/system/certificates/IssuedCertificates'
import { TemplateGallery } from '@/components/system/certificates/TemplateGallery'
import { PageHeader } from '@/components/system/primitives/PageHeader'
import { useSystemUser } from '@/components/system/shell/SystemShell'
import { buttonVariants } from '@/components/ui/button'
import { useI18n } from '@/lib/system/i18n'
import { can } from '@/lib/system/permissions'

export default function CertificatesPage() {
  const { t } = useI18n()
  const user = useSystemUser()
  const canIssue = !!user && can(user, 'certificates.issue')

  return (
    <>
      <PageHeader
        title={t('certificates.heading')} description={t('certificates.subheading')}
        actions={canIssue && (
          <Link href="/certificates/new" className={buttonVariants({ size: 'sm' })}>
            <Plus className="size-4" /> {t('certificates.newCertificate')}
          </Link>
        )}
      />
      <div className="space-y-10">
        <TemplateGallery canIssue={canIssue} />
        <IssuedCertificates />
      </div>
    </>
  )
}
