import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '@/lib/system/i18n'
import type { Lesson } from '@/types/system/lesson'
import { WeekDayGrid } from './WeekDayGrid'

describe('WeekDayGrid on a Cairo clock', () => {
  const original = process.env.TZ
  beforeEach(() => { process.env.TZ = 'Africa/Cairo' })
  afterEach(() => { process.env.TZ = original })

  // The week view's columns: local midnights, which in UTC are still the day before.
  const days = () => [new Date(2026, 11, 20), new Date(2026, 11, 21), new Date(2026, 11, 22)]

  function renderGrid(lessons: Lesson[] = []) {
    const onCellSelect = vi.fn()
    const { container } = render(
      <I18nProvider>
        <WeekDayGrid days={days()} lessons={lessons} showFullDay onLessonClick={() => {}} onCellSelect={onCellSelect} />
      </I18nProvider>,
    )
    const columns = [...container.querySelectorAll<HTMLElement>('.flex-1.relative')]
    return { columns, onCellSelect }
  }

  it('selects the day and time that was dragged over', () => {
    const { columns, onCellSelect } = renderGrid()
    const cells = columns[1].children

    fireEvent.pointerDown(cells[36])   // Monday 21st, 18:00
    fireEvent.pointerEnter(cells[37])
    fireEvent.pointerUp(window)

    expect(onCellSelect).toHaveBeenCalledWith({ date: '2026-12-21', startTime: '18:00', durationMinutes: 60 })
  })

  it('draws a lesson in the column of the day the user sees it on', () => {
    const lesson = {
      id: 1, scheduled_at: '2026-12-20T22:30:00.000000Z', duration_minutes: 60, status: 'scheduled',
      session_number_hours: 0, student: { id: 1, name: 'Aicha' }, teacher: null, package: null,
    } as unknown as Lesson
    const { columns } = renderGrid([lesson])

    // 22:30 UTC on the 20th is 00:30 on Monday the 21st.
    expect(columns[1].contains(screen.getByText(/Aicha/))).toBe(true)
  })
})
