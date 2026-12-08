import { describe, it, expect } from 'vitest'
import { defaultSectionIds } from './leadDefaults'

describe('defaultSectionIds', () => {
  it('picks the French section by its name, whatever its id', () => {
    // Production as it stands: the French section kept the id of the "English" it was renamed from.
    const sections = [
      { id: 'arabic', name: 'Arabic' },
      { id: 'english', name: 'Francais' },
      { id: 'francais', name: 'English' },
    ]

    expect(defaultSectionIds(sections)).toEqual(['english'])
  })

  it.each(['Français', 'FRANÇAIS', 'French', 'Section française', 'FR'])('recognises "%s"', name => {
    expect(defaultSectionIds([{ id: 'x', name: 'Arabic' }, { id: 'fr-id', name }])).toEqual(['fr-id'])
  })

  it('leaves a new lead without a section when there is no French one', () => {
    expect(defaultSectionIds([{ id: 'arabic', name: 'Arabic' }, { id: 'english', name: 'English' }])).toEqual([])
    expect(defaultSectionIds([{ id: 'x', name: 'Frontière' }])).toEqual([])
  })
})
