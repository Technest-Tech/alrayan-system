import type { LeadOption } from '@/hooks/system/useLeadOptions'

/**
 * The seven sources the CRM shipped with. Leads saved before sources became configurable store
 * these ids, and the code itself still writes `website_form` (public site) and `manual_entry`
 * (nothing picked) — so they keep a translated name even after the academy removes them from the
 * list in Settings.
 *
 * `name` is the name the server gives each one by default (LeadSources::DEFAULTS): while a source
 * still has it, the academy hasn't renamed it and the translation is shown instead.
 */
export const BUILT_IN_SOURCES: Record<string, { name: string; key: string }> = {
  google_ads:       { name: 'Google Ads',       key: 'leads.sourceGoogleAds' },
  facebook_ads:     { name: 'Facebook Ads',     key: 'leads.sourceFacebookAds' },
  instagram_ads:    { name: 'Instagram',        key: 'leads.sourceInstagramShort' },
  whatsapp_direct:  { name: 'WhatsApp',         key: 'leads.sourceWhatsappDirect' },
  student_referral: { name: 'Student referral', key: 'leads.sourceStudentReferral' },
  website_form:     { name: 'Website form',     key: 'leads.sourceWebsiteForm' },
  manual_entry:     { name: 'Manual entry',     key: 'leads.sourceManualEntry' },
}

/**
 * What to call a source: the name the academy gave it in Settings, the translation of a built-in
 * one it hasn't renamed, or — for an id no longer on the list and not built in — the id itself.
 */
export function sourceName(id: string, configured: LeadOption[] | undefined, t: (key: string) => string): string {
  const row = configured?.find(s => s.id === id)
  const builtIn = BUILT_IN_SOURCES[id]

  if (row && (!builtIn || row.name !== builtIn.name)) return row.name
  if (builtIn) return t(builtIn.key)
  return row?.name ?? id.replace(/_/g, ' ')
}

/**
 * The sources to offer in a picker: the configured list, plus `current` when a lead still has a
 * source that has since been removed from it (so the picker doesn't show it as blank).
 */
export function sourceChoices(
  configured: LeadOption[] | undefined,
  t: (key: string) => string,
  current?: string | null,
): { value: string; label: string }[] {
  const list = configured ?? []
  const choices = list.map(s => ({ value: s.id, label: sourceName(s.id, list, t) }))
  if (current && !list.some(s => s.id === current)) {
    choices.push({ value: current, label: sourceName(current, list, t) })
  }
  return choices
}
