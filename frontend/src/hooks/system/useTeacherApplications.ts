'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/system/api'
import type {
  TeacherApplicationFilters,
  TeacherApplicationRow,
  TeacherApplicationStats,
} from '@/types/system/teacherApplication'

const KEY = ['system', 'site', 'teacher-applications']

/** Laravel's paginator shape for the applications list. */
interface ApplicationPage {
  data: TeacherApplicationRow[]
  current_page: number
  last_page: number
  total: number
}

function toQuery(filters: TeacherApplicationFilters): string {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.gender) params.set('gender', filters.gender)
  if (filters.subject) params.set('subject', filters.subject)
  if (filters.search) params.set('search', filters.search)
  if (filters.page && filters.page > 1) params.set('page', String(filters.page))

  const query = params.toString()
  return query ? `?${query}` : ''
}

export function useTeacherApplications(filters: TeacherApplicationFilters) {
  return useQuery({
    queryKey: [...KEY, 'list', filters],
    queryFn: () => api<ApplicationPage>(`/site/teacher-applications${toQuery(filters)}`),
    placeholderData: (previous) => previous,
  })
}

export function useTeacherApplicationStats() {
  return useQuery({
    queryKey: [...KEY, 'stats'],
    queryFn: () =>
      api<{ data: TeacherApplicationStats }>('/site/teacher-applications/stats').then((r) => r.data),
  })
}

export function useUpdateTeacherApplication() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: Pick<TeacherApplicationRow, 'id'> & Partial<Pick<TeacherApplicationRow, 'status' | 'admin_notes'>>) =>
      api<{ data: TeacherApplicationRow }>(`/site/teacher-applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteTeacherApplication() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<null>(`/site/teacher-applications/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
