/**
 * Defaults a brand-new lead starts with.
 *
 * Nearly every lead the academy takes is for its French section, so a new lead starts there
 * instead of making staff pick it each time. The section is found by its NAME: ids are fixed when
 * a section is first created, and the academy's French section was created as "English" and then
 * renamed (its id is still `english`).
 */

/** "Français" → "francais": lower case, accents and punctuation dropped. */
function normalise(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const FRENCH = new Set(['fr', 'francais', 'francaise', 'french'])

/** The section(s) a new lead is put in: the French one, when Settings has one. */
export function defaultSectionIds(sections: readonly { id: string; name: string }[]): string[] {
  const french = sections.find(s => normalise(s.name).split(' ').some(word => FRENCH.has(word)))

  return french ? [french.id] : []
}
