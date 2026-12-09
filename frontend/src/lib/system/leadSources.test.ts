import { describe, expect, it } from 'vitest'
import { sourceChoices, sourceName } from './leadSources'

const t = (key: string) => `«${key}»`

const DEFAULTS = [
  { id: 'google_ads', name: 'Google Ads' },
  { id: 'manual_entry', name: 'Manual entry' },
]

describe('sourceName', () => {
  it('translates a built-in source the academy has not renamed', () => {
    expect(sourceName('google_ads', DEFAULTS, t)).toBe('«leads.sourceGoogleAds»')
  })

  it('shows the name the academy gave a built-in source it renamed', () => {
    expect(sourceName('google_ads', [{ id: 'google_ads', name: 'Google' }], t)).toBe('Google')
  })

  it('shows the name of a source the academy added', () => {
    expect(sourceName('leboncoin', [{ id: 'leboncoin', name: 'Le Bon Coin' }], t)).toBe('Le Bon Coin')
  })

  it('still names a built-in source that was removed from the list', () => {
    expect(sourceName('website_form', [{ id: 'leboncoin', name: 'Leboncoin' }], t)).toBe('«leads.sourceWebsiteForm»')
  })

  it('falls back to the id for a removed source of the academy’s own', () => {
    expect(sourceName('tiktok_ads', [], t)).toBe('tiktok ads')
  })

  it('works before the list has loaded', () => {
    expect(sourceName('manual_entry', undefined, t)).toBe('«leads.sourceManualEntry»')
  })
})

describe('sourceChoices', () => {
  it('offers the configured list in its order', () => {
    expect(sourceChoices([{ id: 'leboncoin', name: 'Leboncoin' }, ...DEFAULTS], t)).toEqual([
      { value: 'leboncoin', label: 'Leboncoin' },
      { value: 'google_ads', label: '«leads.sourceGoogleAds»' },
      { value: 'manual_entry', label: '«leads.sourceManualEntry»' },
    ])
  })

  it('keeps a lead’s removed source so the picker is not blank', () => {
    expect(sourceChoices(DEFAULTS, t, 'instagram_ads').at(-1)).toEqual({
      value: 'instagram_ads',
      label: '«leads.sourceInstagramShort»',
    })
    expect(sourceChoices(DEFAULTS, t, 'google_ads')).toHaveLength(2)
  })
})
