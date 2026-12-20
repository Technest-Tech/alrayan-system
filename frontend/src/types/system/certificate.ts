import type { StoredDesign } from '@/lib/system/certificates/design'

export const CERTIFICATE_TYPES = ['course_completion', 'hifz_milestone', 'ijazah', 'other'] as const
export type CertificateType = (typeof CERTIFICATE_TYPES)[number]

export interface Certificate {
  id:                 number
  certificate_number: string
  type:               CertificateType
  /** Null on certificates issued before they kept their template. */
  template:           string | null
  /** Only sent with a single certificate, never in a list. */
  design?:            StoredDesign
  title:              string
  description:        string | null
  issued_on:          string
  is_revoked:         boolean
  revoked_at:         string | null
  student:            { id: number | null; name: string | null } | null
  course:             { id: number | null; name: string | null } | null
  teacher:            { id: number | null; name: string | null } | null
  issued_by:          string | null
  created_at:         string
}
