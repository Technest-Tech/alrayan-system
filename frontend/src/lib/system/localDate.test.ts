import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { browserTimezone, localDateKey, localDateTimeInput, localMonthKey } from './localDate'

describe('local dates', () => {
  const original = process.env.TZ
  beforeEach(() => { process.env.TZ = 'Africa/Cairo' })
  afterEach(() => { process.env.TZ = original })

  it('keeps a calendar column on its own day', () => {
    // Local midnight in Cairo is 22:00 the day before in UTC.
    const monday = new Date(2026, 11, 21)
    expect(monday.toISOString().slice(0, 10)).toBe('2026-12-20')
    expect(localDateKey(monday)).toBe('2026-12-21')
  })

  it('files a lesson under the day and month the user sees it on', () => {
    expect(localDateKey('2026-12-31T22:30:00.000000Z')).toBe('2027-01-01')
    expect(localMonthKey('2026-12-31T22:30:00.000000Z')).toBe('2027-01')
  })

  it('opens a saved lesson at the time it was saved, so saving again does not move it', () => {
    for (const saved of ['2026-12-21T16:00:00.000Z', '2026-07-21T15:30:00.000Z']) {
      expect(new Date(localDateTimeInput(saved)).toISOString()).toBe(saved)
    }
    expect(localDateTimeInput('2026-12-21T16:00:00.000Z')).toBe('2026-12-21T18:00')
  })

  it('names the timezone of the clock', () => {
    expect(browserTimezone()).toBe('Africa/Cairo')
  })
})
