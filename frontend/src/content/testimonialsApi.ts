import type { Locale } from '@/i18n/config'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8001'

type ApiTestimonial = {
  id: number
  type: 'video' | 'screenshot'
  youtube_id: string | null
  portrait: boolean
  image_url: string | null
  image_width: number | null
  image_height: number | null
  name: string | null
  caption: string | null
}

export type StudentVideo = {
  id: number
  youtubeId: string
  /** Filmed upright on a phone (9:16) rather than landscape (16:9). */
  portrait: boolean
  name: string | null
  caption: string | null
}

export type StudentScreenshot = {
  id: number
  src: string
  width: number
  height: number
  name: string | null
  caption: string | null
}

export type StudentTestimonials = { videos: StudentVideo[]; screenshots: StudentScreenshot[] }

/**
 * Published student videos and message screenshots, managed in
 * Site → Student testimonials. Null when the API cannot be reached, which is not
 * the same as having none.
 *
 * Cached for a minute: the header asks on every page whether there is anything
 * to link to, and every visitor's request reaches the API from this server's one
 * address, so asking each time would eat into its rate limit.
 */
export async function fetchTestimonials(locale: Locale): Promise<StudentTestimonials | null> {
  try {
    const res = await fetch(`${API}/api/v1/testimonials?locale=${locale}`, { next: { revalidate: 60 } })
    if (!res.ok) return null
    const { data } = (await res.json()) as { data: ApiTestimonial[] }

    return {
      videos: data.flatMap((t) =>
        t.type === 'video' && t.youtube_id
          ? [{ id: t.id, youtubeId: t.youtube_id, portrait: t.portrait, name: t.name, caption: t.caption }]
          : [],
      ),
      screenshots: data.flatMap((t) =>
        t.type === 'screenshot' && t.image_url
          ? [{
              id: t.id,
              src: t.image_url,
              // A phone screen's shape, for the rare upload whose size is unknown.
              width: t.image_width ?? 1080,
              height: t.image_height ?? 1920,
              name: t.name,
              caption: t.caption,
            }]
          : [],
      ),
    }
  } catch {
    return null
  }
}

export function hasTestimonials(t: StudentTestimonials): boolean {
  return t.videos.length + t.screenshots.length > 0
}

/** Whether the header links to the page: not while it is known to be empty. */
export async function showTestimonialsLink(locale: Locale): Promise<boolean> {
  const testimonials = await fetchTestimonials(locale)
  return testimonials === null || hasTestimonials(testimonials)
}
