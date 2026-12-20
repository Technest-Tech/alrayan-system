'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/system/api'
import type { SiteTestimonial, YouTubeVideoInfo } from '@/types/system/siteTestimonial'

const KEY = ['system', 'site', 'testimonials']

export function useSiteTestimonials() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<{ data: SiteTestimonial[] }>('/site/testimonials').then((r) => r.data),
  })
}

/** Look up a pasted YouTube link; an error means the site could not play it. */
export function useYouTubeVideo(url: string) {
  return useQuery({
    queryKey: ['system', 'site', 'youtube-video', url],
    queryFn: () =>
      api<{ data: YouTubeVideoInfo }>('/site/testimonials/video', {
        method: 'POST',
        body: JSON.stringify({ url }),
      }).then((r) => r.data),
    enabled: url !== '',
    retry: false,
    // Not cached: staff fix a private video on YouTube and paste the same link again.
    gcTime: 0,
  })
}

export function useCreateSiteTestimonial() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<SiteTestimonial> & { youtube_url?: string }) =>
      api<{ data: SiteTestimonial }>('/site/testimonials', {
        method: 'POST',
        body: JSON.stringify(data),
      }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useUpdateSiteTestimonial() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<SiteTestimonial> & { id: number }) =>
      api<{ data: SiteTestimonial }>(`/site/testimonials/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteSiteTestimonial() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<null>(`/site/testimonials/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

/** Save the display order of the videos, or of the screenshots: ids in their final order. */
export function useReorderSiteTestimonials() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: number[]) =>
      api<{ data: SiteTestimonial[] }>('/site/testimonials/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }).then((r) => r.data),
    onSuccess: (data) => qc.setQueryData(KEY, data),
  })
}
