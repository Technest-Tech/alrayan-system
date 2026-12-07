/** Hiring steps, in order. Mirrors TeacherApplication::STATUSES on the API. */
export const APPLICATION_STATUSES = ['new', 'reviewing', 'interview', 'accepted', 'rejected'] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]

export const APPLICATION_SUBJECTS = ['quran', 'tajweed', 'hifz', 'arabic', 'islamic_studies'] as const
export type ApplicationSubject = (typeof APPLICATION_SUBJECTS)[number]

export const APPLICATION_LANGUAGES = ['arabic', 'french', 'english', 'other'] as const
export type ApplicationLanguage = (typeof APPLICATION_LANGUAGES)[number]

/** An application sent from the public site's "Join us as a teacher" form. */
export interface TeacherApplicationRow {
  id: number
  reference: string
  name: string
  email: string
  phone: string
  country: string | null
  gender: 'female' | 'male' | null
  subjects: ApplicationSubject[]
  languages: ApplicationLanguage[]
  years_experience: number | null
  has_ijazah: boolean | null
  teaches_children: boolean | null
  qualifications: string | null
  message: string
  cv_url: string | null
  locale: 'en' | 'fr' | null
  status: ApplicationStatus
  admin_notes: string | null
  created_at: string
  updated_at: string
}

export interface TeacherApplicationStats {
  total: number
  by_status: Record<ApplicationStatus, number>
}

export interface TeacherApplicationFilters {
  status?: ApplicationStatus | null
  gender?: 'female' | 'male' | null
  subject?: ApplicationSubject | null
  search?: string | null
  page?: number
}
