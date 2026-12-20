export type SiteTestimonialType = 'video' | 'screenshot'

/** A student's video or message screenshot on the public testimonials page. */
export interface SiteTestimonial {
  id: number
  type: SiteTestimonialType
  youtube_id: string | null
  portrait: boolean
  image_url: string | null
  image_width: number | null
  image_height: number | null
  name: string | null
  caption: string | null
  caption_fr: string | null
  published: boolean
  sort_order: number
}

/** What the server read from a pasted YouTube link. */
export interface YouTubeVideoInfo {
  youtube_id: string
  /** Null when YouTube could not be reached to ask. */
  title: string | null
  portrait: boolean
}
