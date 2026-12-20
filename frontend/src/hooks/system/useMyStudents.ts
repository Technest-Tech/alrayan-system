'use client'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, type Paginated } from '@/lib/system/api'
import type { MyStudent, MyStudentProfile, StudentHistoryLesson } from '@/types/system/teacherStudent'

const KEY = ['system', 'teachers', 'me', 'students'] as const

/**
 * The authenticated teacher's own students (card grid on /teacher/students).
 * Backed by the perm-free, server-scoped `GET /teachers/me/students`.
 */
export function useMyStudents(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<{ data: MyStudent[] }>('/teachers/me/students').then(r => r.data),
    enabled: options.enabled ?? true,
  })
}

/** One of the teacher's own students, with their packages and lesson totals. */
export function useMyStudent(id: number) {
  return useQuery({
    queryKey: [...KEY, id],
    queryFn: () => api<{ data: MyStudentProfile }>(`/teachers/me/students/${id}`).then(r => r.data),
    enabled: id > 0,
  })
}

/** The student's past lessons, newest first, optionally only those of one package. */
export function useMyStudentLessons(id: number, filters: { page: number; packageId: number | null }) {
  const params = new URLSearchParams({ page: String(filters.page) })
  if (filters.packageId) params.set('package_id', String(filters.packageId))

  return useQuery({
    queryKey: [...KEY, id, 'lessons', filters],
    queryFn: () => api<Paginated<StudentHistoryLesson>>(`/teachers/me/students/${id}/lessons?${params}`),
    enabled: id > 0,
    placeholderData: keepPreviousData,
  })
}
