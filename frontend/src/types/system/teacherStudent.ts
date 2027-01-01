import type { LessonStatus } from './lesson'
import type { Student } from './student'

/** A student's lesson package as the teacher sees it: hours only, never its price or payment. */
export interface PackageProgress {
  id: number
  number: number
  state: 'completed' | 'current' | 'upcoming'
  hours: number
  used_hours: number
  remaining_hours: number
  lessons_count: number
  first_lesson_at: string | null
  last_lesson_at: string | null
}

/** A card on My Students. The package is null until the student has enrolled. */
export interface MyStudent extends Student {
  current_package: PackageProgress | null
  /** The other teachers of this student. Their lessons use up the same package. */
  co_teachers?: string[]
}

export interface MyStudentProfile extends Omit<MyStudent, 'currency' | 'monthly_price_minor' | 'custom_discount_pct'> {
  packages: PackageProgress[]
  stats: {
    lessons_taken: number
    hours_taken: number
    absences: number
    cancelled: number
  }
  next_lesson: { id: number; scheduled_at: string; duration_minutes: number } | null
}

export interface StudentHistoryLesson {
  id: number
  scheduled_at: string
  duration_minutes: number
  status: LessonStatus
  subject: string | null
  evaluation: string | null
  teacher_name: string | null
  content: string | null
  homework: string | null
  notes: string | null
  /** Empty when the lesson used no package hours; two entries when it was split. */
  packages: { number: number | null; hours: number }[]
}
