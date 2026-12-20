/**
 * Lesson times come from the API in UTC and are shown on the user's own clock. Reading the day or
 * the time off `toISOString()` gives the UTC one instead: in Cairo, midnight on Monday is still
 * Sunday there, and 18:00 is 16:00. Use these wherever a date is shown, typed or compared.
 */

const pad = (n: number) => String(n).padStart(2, '0')

/** The day on the user's calendar, as YYYY-MM-DD. */
export function localDateKey(at: Date | string): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The month on the user's calendar, as YYYY-MM. */
export function localMonthKey(at: Date | string): string {
  return localDateKey(at).slice(0, 7)
}

/** The value a `datetime-local` input needs to show this moment on the user's clock. */
export function localDateTimeInput(at: Date | string): string {
  const d = new Date(at)
  return `${localDateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The timezone of the user's clock, e.g. "Africa/Cairo". */
export function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
