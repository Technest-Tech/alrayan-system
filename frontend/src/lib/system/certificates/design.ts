import { certificateBrand, PALETTES } from './brand'
import type { CertificateType } from '@/types/system/certificate'

export const TEMPLATE_KEYS = ['mihrab', 'illumination', 'dome'] as const
export type TemplateKey = (typeof TEMPLATE_KEYS)[number]

export type CertificateLanguage = 'en' | 'fr'

export const FONT_KEYS = ['flared', 'script', 'editorial', 'modern'] as const
export type FontKey = (typeof FONT_KEYS)[number]

export const MOTIF_KEYS = ['star', 'rosette', 'lattice'] as const
export type MotifKey = (typeof MOTIF_KEYS)[number]

export const ORNAMENT_KEYS = ['soft', 'medium', 'strong'] as const
export type OrnamentKey = (typeof ORNAMENT_KEYS)[number]

export interface CertificateColors {
  paper: string
  ink: string
  primary: string
  accent: string
}

export interface CertificateVisibility {
  logo: boolean
  basmala: boolean
  arabicTitle: boolean
  seal: boolean
  hijriDate: boolean
  number: boolean
}

export interface CertificateTheme {
  colors: CertificateColors
  font: FontKey
  motif: MotifKey
  ornament: OrnamentKey
  /** A data URI replacing the academy logo, or null for the academy logo. */
  logo: string | null
  show: CertificateVisibility
}

export interface CertificateContent {
  heading: string
  arabicTitle: string
  intro: string
  studentName: string
  lead: string
  achievement: string
  note: string
  directorName: string
  directorRole: string
  directorSignature: string | null
  teacherName: string
  teacherRole: string
  teacherSignature: string | null
  footer: string
}

export type ContentField = keyof CertificateContent

/** What is stored with a certificate and with a customised template. */
export interface CertificateDesign {
  language: CertificateLanguage
  theme: CertificateTheme
  content: CertificateContent
}

// ─── Wording ─────────────────────────────────────────────────────────────────

/** The fields whose wording follows the certificate's type and language. */
export const WORDING_FIELDS = ['heading', 'arabicTitle', 'intro', 'lead', 'note', 'directorRole', 'teacherRole'] as const
type Wording = Pick<CertificateContent, (typeof WORDING_FIELDS)[number]>

const ARABIC_TITLES: Record<CertificateType, string> = {
  course_completion: 'شهادة إتمام',
  hifz_milestone: 'شهادة حفظ',
  ijazah: 'إجازة',
  other: 'شهادة تقدير',
}

const WORDING: Record<CertificateLanguage, {
  intro: string
  directorRole: string
  teacherRole: string
  types: Record<CertificateType, { heading: string; lead: string; note: string }>
}> = {
  en: {
    intro: 'This certifies that',
    directorRole: 'Academy director',
    teacherRole: 'Teacher',
    types: {
      course_completion: {
        heading: 'Certificate of Completion',
        lead: 'has successfully completed',
        note: 'In recognition of steady attendance, careful practice and good manners throughout the course.',
      },
      hifz_milestone: {
        heading: 'Certificate of Memorization',
        lead: 'has memorized',
        note: 'May Allah make the Quran a light in the heart and a companion for life.',
      },
      ijazah: {
        heading: 'Ijazah',
        lead: 'is granted permission to recite and to teach',
        note: 'Having recited the Quran to the teacher from beginning to end, with tajweed.',
      },
      other: {
        heading: 'Certificate of Achievement',
        lead: 'is congratulated for',
        note: 'With our thanks, and our prayers for continued success.',
      },
    },
  },
  fr: {
    intro: 'Nous certifions que',
    directorRole: 'Direction de l’académie',
    teacherRole: 'Professeur',
    types: {
      course_completion: {
        heading: 'Certificat de réussite',
        lead: 'a suivi avec succès la formation',
        note: 'En reconnaissance de son assiduité, de son travail régulier et de son bon comportement tout au long du cours.',
      },
      hifz_milestone: {
        heading: 'Certificat de mémorisation',
        lead: 'a mémorisé',
        note: 'Qu’Allah fasse du Coran une lumière dans son cœur et un compagnon pour toute sa vie.',
      },
      ijazah: {
        heading: 'Ijazah',
        lead: 'reçoit l’autorisation de réciter et d’enseigner',
        note: 'Après avoir récité le Coran du début à la fin à son professeur, avec les règles du tajwid.',
      },
      other: {
        heading: 'Certificat de mérite',
        lead: 'reçoit nos félicitations pour',
        note: 'Avec nos remerciements et nos vœux de réussite pour la suite.',
      },
    },
  },
}

export function defaultWording(type: CertificateType, language: CertificateLanguage): Wording {
  const words = WORDING[language]
  return {
    ...words.types[type],
    arabicTitle: ARABIC_TITLES[type],
    intro: words.intro,
    directorRole: words.directorRole,
    teacherRole: words.teacherRole,
  }
}

/**
 * Move the wording to another type or language. A field the person has rewritten
 * stays as they wrote it; one that still holds a standard text gets the new one.
 */
export function rewordContent(
  content: CertificateContent,
  from: { type: CertificateType; language: CertificateLanguage },
  to: { type: CertificateType; language: CertificateLanguage },
): CertificateContent {
  const before = defaultWording(from.type, from.language)
  const after = defaultWording(to.type, to.language)
  const next = { ...content }
  for (const field of WORDING_FIELDS) {
    if (content[field] === before[field]) next[field] = after[field]
  }
  return next
}

/** Shown on the gallery and while the real values are still empty. */
export const SAMPLES: Record<CertificateLanguage, Pick<CertificateContent, 'studentName' | 'achievement' | 'teacherName'>> = {
  en: { studentName: 'Maryam Haddad', achievement: 'Quran Recitation with Tajweed, Level 2', teacherName: 'Ibrahim Mansour' },
  fr: { studentName: 'Maryam Haddad', achievement: 'Récitation du Coran avec tajwid, niveau 2', teacherName: 'Ibrahim Mansour' },
}

/** What the preview says where nothing has been written yet. */
export const PLACEHOLDERS: Record<CertificateLanguage, Pick<CertificateContent, 'studentName' | 'achievement'>> = {
  en: { studentName: 'Student’s name', achievement: 'Course or achievement' },
  fr: { studentName: 'Nom de l’élève', achievement: 'Cours ou réussite' },
}

// ─── Templates ───────────────────────────────────────────────────────────────

export type ColorRole = keyof CertificateColors

/** The colours each template really uses, in the order they are offered. */
export const TEMPLATE_COLOR_ROLES: Record<TemplateKey, ColorRole[]> = {
  mihrab: ['primary', 'accent', 'paper', 'ink'],
  illumination: ['primary', 'accent', 'paper', 'ink'],
  dome: ['primary', 'accent', 'paper'],
}

const BRAND_COLORS = PALETTES.find((p) => p.key === certificateBrand.palette)!.colors

const TEMPLATE_THEMES: Record<TemplateKey, Omit<CertificateTheme, 'logo'>> = {
  mihrab: {
    colors: BRAND_COLORS,
    font: 'editorial',
    motif: 'rosette',
    ornament: 'medium',
    show: { logo: true, basmala: false, arabicTitle: true, seal: false, hijriDate: false, number: true },
  },
  illumination: {
    colors: { ...BRAND_COLORS, paper: '#FFFEFA' },
    font: 'script',
    motif: 'star',
    ornament: 'medium',
    show: { logo: true, basmala: true, arabicTitle: true, seal: true, hijriDate: false, number: true },
  },
  dome: {
    colors: BRAND_COLORS,
    font: 'flared',
    motif: 'star',
    ornament: 'medium',
    show: { logo: true, basmala: false, arabicTitle: true, seal: false, hijriDate: false, number: true },
  },
}

export function isTemplateKey(value: unknown): value is TemplateKey {
  return TEMPLATE_KEYS.includes(value as TemplateKey)
}

export function defaultDesign(
  template: TemplateKey,
  type: CertificateType = 'course_completion',
  language: CertificateLanguage = certificateBrand.language,
): CertificateDesign {
  return {
    language,
    theme: { ...structuredClone(TEMPLATE_THEMES[template]), logo: null },
    content: {
      ...defaultWording(type, language),
      studentName: '',
      achievement: '',
      directorName: '',
      directorSignature: null,
      teacherName: '',
      teacherSignature: null,
      footer: certificateBrand.website,
    },
  }
}

export type StoredDesign = {
  language?: CertificateLanguage | null
  theme?: (Partial<Omit<CertificateTheme, 'colors' | 'show'>> & {
    colors?: Partial<CertificateColors> | null
    show?: Partial<CertificateVisibility> | null
  }) | null
  content?: { [K in ContentField]?: string | null } | null
} | null | undefined

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

/**
 * Complete a stored design. The API returns a cleared text as null, and a design
 * saved before an option existed doesn't have it: both must still draw.
 */
export function readDesign(template: TemplateKey, stored: StoredDesign): CertificateDesign {
  const base = defaultDesign(template, 'course_completion', stored?.language ?? certificateBrand.language)
  if (!stored) return base

  const theme = stored.theme ?? {}
  const content = { ...base.content }
  for (const [key, value] of Object.entries(stored.content ?? {}) as [ContentField, string | null][]) {
    if (key === 'directorSignature' || key === 'teacherSignature') content[key] = value || null
    else if (key in content) content[key] = value ?? ''
  }

  return {
    language: base.language,
    theme: {
      colors: { ...base.theme.colors, ...(theme.colors ?? {}) },
      font: oneOf(theme.font, FONT_KEYS, base.theme.font),
      motif: oneOf(theme.motif, MOTIF_KEYS, base.theme.motif),
      ornament: oneOf(theme.ornament, ORNAMENT_KEYS, base.theme.ornament),
      logo: theme.logo || null,
      show: { ...base.theme.show, ...(theme.show ?? {}) },
    },
    content,
  }
}

/** A template keeps its look and wording, never one student's details. */
export function toTemplateDesign(design: CertificateDesign): CertificateDesign {
  return {
    ...design,
    content: { ...design.content, studentName: '', achievement: '', teacherName: '', teacherSignature: null },
  }
}

// ─── Dates ───────────────────────────────────────────────────────────────────

function parseDay(day: string): Date | null {
  const [y, m, d] = day.split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d, 12) : null
}

export function formatDay(day: string, language: CertificateLanguage): string {
  const date = parseDay(day)
  if (!date) return ''
  return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  }).format(date)
}

export function formatHijriDay(day: string, language: CertificateLanguage): string {
  const date = parseDay(day)
  if (!date) return ''
  const parts = new Intl.DateTimeFormat(`${language}-u-ca-islamic-umalqura`, {
    day: 'numeric', month: 'long', year: 'numeric',
  }).formatToParts(date)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('day')} ${part('month')} ${part('year')} ${language === 'fr' ? 'H' : 'AH'}`
}
