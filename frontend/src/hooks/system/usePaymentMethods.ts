'use client'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/system/api'

/** A payment method a lead can be marked with — configured in Settings → Payment methods. */
export interface LeadPaymentMethod {
  id: string
  name: string
}

const KEY = ['system', 'settings', 'payment-methods']

export function usePaymentMethods() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<{ data: LeadPaymentMethod[] }>('/settings/payment-methods').then(r => r.data),
    staleTime: 60_000,
  })
}

export function useUpdatePaymentMethods() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (methods: LeadPaymentMethod[]) =>
      api<{ data: LeadPaymentMethod[] }>('/settings/payment-methods', {
        method: 'PUT',
        body: JSON.stringify({ methods }),
      }).then(r => r.data),
    onSuccess: data => qc.setQueryData(KEY, data),
  })
}
