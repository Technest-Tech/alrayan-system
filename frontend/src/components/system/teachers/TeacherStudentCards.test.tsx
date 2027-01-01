import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { I18nProvider } from '@/lib/system/i18n'
import type { MyStudent } from '@/types/system/teacherStudent'
import { TeacherStudentCards } from './TeacherStudentCards'

const student = {
  id: 7, name: 'Lina Haddad', email: null, whatsapp: null, country: 'FR', timezone: 'Europe/Paris',
  student_type: 'adult', guardian: null, course: null, status: 'active',
  sessions_per_month: 8, session_duration_min: 60, enrolled_at: null,
  current_package: {
    id: 3, number: 2, state: 'current', hours: 8, used_hours: 2.5, remaining_hours: 5.5,
    lessons_count: 3, first_lesson_at: null, last_lesson_at: null,
  },
} as unknown as MyStudent

const show = (s: MyStudent, profileBase?: string) =>
  render(<I18nProvider><TeacherStudentCards students={[s]} isLoading={false} profileBase={profileBase} showStats={false} /></I18nProvider>)

describe('TeacherStudentCards', () => {
  it('shows a teacher the package in hours and opens the teacher profile', () => {
    show(student, '/teacher/students')

    expect(screen.getByText('Package #2')).toBeInTheDocument()
    expect(screen.getByText('2.5h of 8h used')).toBeInTheDocument()
    expect(screen.getByText('5.5h left')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lina Haddad' })).toHaveAttribute('href', '/teacher/students/7')
  })

  it('says so when the student has no package yet', () => {
    show({ ...student, current_package: null })
    expect(screen.getByText('No package yet')).toBeInTheDocument()
  })

  it('tells the teacher who else teaches a shared student', () => {
    show({ ...student, co_teachers: ['Omar Said', 'Sara Ali'] })
    expect(screen.getByText('Also taught by Omar Said, Sara Ali')).toBeInTheDocument()
  })

  it('says nothing about sharing when the teacher has the student alone', () => {
    show({ ...student, co_teachers: [] })
    expect(screen.queryByText(/also taught by/i)).not.toBeInTheDocument()
  })

  it("keeps the admin's cards, which carry no package, on the admin profile", () => {
    show({ ...student, current_package: undefined } as unknown as MyStudent)

    expect(screen.queryByText(/package/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lina Haddad' })).toHaveAttribute('href', '/students/7')
  })
})
