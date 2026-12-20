'use client'
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type Paginated } from '@/lib/system/api'
import type { CertificateDesign, StoredDesign, TemplateKey } from '@/lib/system/certificates/design'
import type { Certificate, CertificateType } from '@/types/system/certificate'

interface CertFilters {
  type?: string
  student_id?: number | string
  q?: string
  page?: number
  per_page?: number
}

export interface CertificatePayload {
  student_id: number
  teacher_id: number | null
  course_id: number | null
  type: CertificateType
  title: string
  description: string | null
  issued_on: string
  template: TemplateKey
  design: CertificateDesign
}

const CERTIFICATES = ['system', 'certificates']
const TEMPLATES = ['system', 'certificate-templates']

export function useCertificates(filters: CertFilters = {}) {
  const params = new URLSearchParams()
  if (filters.type) params.set('filter[type]', filters.type)
  if (filters.student_id) params.set('filter[student_id]', String(filters.student_id))
  if (filters.q) params.set('filter[q]', filters.q)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.per_page) params.set('per_page', String(filters.per_page))
  const qs = params.toString()
  return useQuery({
    queryKey: [...CERTIFICATES, filters],
    queryFn: () => api<Paginated<Certificate>>(`/certificates${qs ? '?' + qs : ''}`),
    placeholderData: keepPreviousData,
  })
}

export function useCertificate(id: number | string | null) {
  return useQuery({
    queryKey: [...CERTIFICATES, 'one', String(id)],
    queryFn: () => api<{ data: Certificate }>(`/certificates/${id}`).then(r => r.data),
    enabled: !!id,
  })
}

export function useStudentCertificates(studentId: number | string) {
  return useQuery({
    queryKey: ['system', 'students', studentId, 'certificates'],
    queryFn: () => api<{ data: Certificate[] }>(`/students/${studentId}/certificates`).then(r => r.data),
    enabled: !!studentId,
  })
}

export function useIssueCertificate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CertificatePayload) =>
      api<{ data: Certificate }>('/certificates', { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: CERTIFICATES }),
  })
}

export function useUpdateCertificate(id: number | string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<CertificatePayload>) =>
      api<{ data: Certificate }>(`/certificates/${id}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: CERTIFICATES }),
  })
}

export function useRevokeCertificate(id: number | string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ data: Certificate }>(`/certificates/${id}/revoke`, { method: 'POST' }).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: CERTIFICATES }),
  })
}

export type SavedTemplates = Partial<Record<TemplateKey, StoredDesign>>

/** The templates the academy has customised; one that is missing is unchanged. */
export function useCertificateTemplates() {
  return useQuery({
    queryKey: TEMPLATES,
    queryFn: () => api<{ data: SavedTemplates }>('/certificates/templates').then(r => r.data),
  })
}

export function useSaveCertificateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ template, design }: { template: TemplateKey; design: CertificateDesign }) =>
      api(`/certificates/templates/${template}`, { method: 'PUT', body: JSON.stringify({ design }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: TEMPLATES }),
  })
}

export function useResetCertificateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (template: TemplateKey) => api(`/certificates/templates/${template}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: TEMPLATES }),
  })
}
