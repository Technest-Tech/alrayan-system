/** 8 → "8h", 2.5 → "2.5h", 1.25 → "1.25h". Reads the same in French and English. */
export function formatHours(hours: number): string {
  return `${Number(hours.toFixed(2))}h`
}
