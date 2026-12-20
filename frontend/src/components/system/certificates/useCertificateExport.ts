'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import type { FontKey } from '@/lib/system/certificates/design'
import { downloadImage, downloadPdf, printCertificate } from '@/lib/system/certificates/export'
import { useI18n } from '@/lib/system/i18n'

const ACTIONS = { pdf: downloadPdf, image: downloadImage, print: printCertificate }
export type ExportKind = keyof typeof ACTIONS

/** Create a file from a drawn certificate; `busy` names the one being made. */
export function useCertificateExport() {
  const { t } = useI18n()
  const [busy, setBusy] = useState<ExportKind | null>(null)

  async function run(kind: ExportKind, svg: SVGSVGElement | null, font: FontKey, stem: string) {
    if (!svg) return
    setBusy(kind)
    try {
      await ACTIONS[kind](svg, font, stem)
    } catch (error) {
      console.error('Certificate export failed', error)
      toast.error(t('certificates.export.failed'))
    } finally {
      setBusy(null)
    }
  }

  return { busy, run }
}
