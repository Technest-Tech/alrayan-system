'use client'
import { useId, type Ref } from 'react'
import { useCertificateFonts } from '@/lib/system/certificates/fonts'
import type { CertificateDesign, TemplateKey } from '@/lib/system/certificates/design'
import { Dome } from './templates/Dome'
import { Illumination } from './templates/Illumination'
import { Mihrab } from './templates/Mihrab'
import { PAGE_HEIGHT, PAGE_WIDTH, type TemplateProps } from './templates/parts'

const TEMPLATES: Record<TemplateKey, (props: TemplateProps) => React.ReactNode> = {
  mihrab: Mihrab,
  illumination: Illumination,
  dome: Dome,
}

interface Props {
  template: TemplateKey
  design: CertificateDesign
  issuedOn: string
  number: string | null
  label: string
  className?: string
  ref?: Ref<SVGSVGElement>
}

/**
 * The certificate itself. The preview, the thumbnails and every export are this
 * one drawing, so what is downloaded is what was on screen.
 */
export function CertificateArt({ template, design, issuedOn, number, label, className, ref }: Props) {
  const uid = `cert${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const ready = useCertificateFonts(design.theme.font)
  const Template = TEMPLATES[template]

  return (
    <svg
      ref={ref} viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`} role="img" aria-label={label}
      className={className} xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block', width: '100%', height: 'auto', opacity: ready ? 1 : 0 }}
    >
      <Template design={design} issuedOn={issuedOn} number={number} uid={uid} />
    </svg>
  )
}
