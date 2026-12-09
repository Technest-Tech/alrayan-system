'use client'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/system/api'

/**
 * A choice offered on a lead that the academy edits in Settings — a payment method or a source.
 * A lead stores the id; renaming keeps the id, so leads already using it show the new name.
 */
export interface LeadOption {
  id: string
  name: string
}

/** The two lists, keyed by the i18n namespace their Settings tab uses. */
export const LEAD_OPTION_LISTS = {
  paymentMethods: { path: '/settings/payment-methods', field: 'methods' },
  leadSources:    { path: '/settings/lead-sources',    field: 'sources' },
} as const

export type LeadOptionListKind = keyof typeof LEAD_OPTION_LISTS

const keyOf = (kind: LeadOptionListKind) => ['system', 'settings', kind]

export function useLeadOptions(kind: LeadOptionListKind) {
  return useQuery({
    queryKey: keyOf(kind),
    queryFn: () => api<{ data: LeadOption[] }>(LEAD_OPTION_LISTS[kind].path).then(r => r.data),
    staleTime: 60_000,
  })
}

export function useUpdateLeadOptions(kind: LeadOptionListKind) {
  const qc = useQueryClient()
  const { path, field } = LEAD_OPTION_LISTS[kind]
  return useMutation({
    mutationFn: (options: LeadOption[]) =>
      api<{ data: LeadOption[] }>(path, {
        method: 'PUT',
        body: JSON.stringify({ [field]: options }),
      }).then(r => r.data),
    onSuccess: data => qc.setQueryData(keyOf(kind), data),
  })
}

export const usePaymentMethods = () => useLeadOptions('paymentMethods')
export const useLeadSources = () => useLeadOptions('leadSources')
