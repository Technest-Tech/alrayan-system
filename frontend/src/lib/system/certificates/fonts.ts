'use client'
import { useEffect, useState } from 'react'
import type { FontKey } from './design'

const BASE = '/certificate-assets/fonts/'

const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2212, U+FEFF, U+FFFD'
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'
const ARABIC = 'U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC'

interface FontFile {
  family: string
  weight: string
  file: string
  range: string
}

// The families are renamed so they can't be confused with the fonts of the panel.
function latin(family: string, stem: string, weight: string): FontFile[] {
  return [
    { family, weight, file: `${stem}-latin.woff2`, range: LATIN },
    { family, weight, file: `${stem}-latin-ext.woff2`, range: LATIN_EXT },
  ]
}

const FILES = {
  marcellus: latin('Cert Marcellus', 'marcellus-400', '400'),
  figtree: latin('Cert Figtree', 'figtree-400_700', '400 700'),
  pinyon: latin('Cert Pinyon', 'pinyonscript-400', '400'),
  caslonDisplay: latin('Cert Caslon Display', 'librecaslondisplay-400', '400'),
  caslonText: [
    ...latin('Cert Caslon Text', 'librecaslontext-400', '400'),
    ...latin('Cert Caslon Text', 'librecaslontext-700', '700'),
  ],
  gloock: latin('Cert Gloock', 'gloock-400', '400'),
  instrument: latin('Cert Instrument', 'instrumentsans-400_700', '400 700'),
  alexandria: [
    ...latin('Cert Alexandria', 'alexandria-300_700', '300 700'),
    { family: 'Cert Alexandria', weight: '300 700', file: 'alexandria-300_700-arabic.woff2', range: ARABIC },
  ],
  amiri: [{ family: 'Cert Amiri', weight: '400', file: 'amiri-400-arabic.woff2', range: ARABIC }],
  reemKufi: [{ family: 'Cert Reem Kufi', weight: '400 700', file: 'reemkufi-400_700-arabic.woff2', range: ARABIC }],
  arefRuqaa: [{ family: 'Cert Aref Ruqaa', weight: '400', file: 'arefruqaa-400-arabic.woff2', range: ARABIC }],
} satisfies Record<string, FontFile[]>

export interface FontStyle {
  family: string
  weight: number
  /** Multiplies the size asked for: a script looks far smaller than a serif. */
  scale: number
}

export interface FontSet {
  heading: FontStyle
  name: FontStyle
  text: FontStyle
  strong: FontStyle
  arabic: FontStyle
  files: FontFile[]
}

/** Arabic follows every family, so a name written in Arabic still gets a fitting face. */
const style = (latinFamily: string, arabicFamily: string, weight = 400, scale = 1): FontStyle => ({
  family: `'${latinFamily}', '${arabicFamily}', serif`,
  weight,
  scale,
})

export const FONT_SETS: Record<FontKey, FontSet> = {
  flared: {
    heading: style('Cert Marcellus', 'Cert Reem Kufi'),
    name: style('Cert Marcellus', 'Cert Reem Kufi'),
    text: style('Cert Figtree', 'Cert Reem Kufi'),
    strong: style('Cert Figtree', 'Cert Reem Kufi', 600),
    arabic: { family: "'Cert Reem Kufi', serif", weight: 500, scale: 1 },
    files: [...FILES.marcellus, ...FILES.figtree, ...FILES.reemKufi],
  },
  script: {
    heading: style('Cert Caslon Display', 'Cert Amiri'),
    name: style('Cert Pinyon', 'Cert Amiri', 400, 1.22),
    text: style('Cert Caslon Text', 'Cert Amiri', 400, 0.94),
    strong: style('Cert Caslon Text', 'Cert Amiri', 700, 0.94),
    arabic: { family: "'Cert Amiri', serif", weight: 400, scale: 1.12 },
    files: [...FILES.caslonDisplay, ...FILES.pinyon, ...FILES.caslonText, ...FILES.amiri],
  },
  editorial: {
    heading: style('Cert Gloock', 'Cert Aref Ruqaa'),
    name: style('Cert Gloock', 'Cert Aref Ruqaa'),
    text: style('Cert Instrument', 'Cert Aref Ruqaa'),
    strong: style('Cert Instrument', 'Cert Aref Ruqaa', 600),
    arabic: { family: "'Cert Aref Ruqaa', serif", weight: 400, scale: 1.1 },
    files: [...FILES.gloock, ...FILES.instrument, ...FILES.arefRuqaa],
  },
  modern: {
    heading: style('Cert Alexandria', 'Cert Alexandria', 500, 0.9),
    name: style('Cert Alexandria', 'Cert Alexandria', 600, 0.9),
    text: style('Cert Alexandria', 'Cert Alexandria', 300, 0.95),
    strong: style('Cert Alexandria', 'Cert Alexandria', 500, 0.95),
    arabic: { family: "'Cert Alexandria', sans-serif", weight: 400, scale: 0.92 },
    files: FILES.alexandria,
  },
}

const loading = new Map<string, Promise<unknown>>()

function loadFile(font: FontFile): Promise<unknown> {
  const key = font.file
  let promise = loading.get(key)
  if (!promise) {
    const face = new FontFace(font.family, `url(${BASE}${font.file})`, {
      weight: font.weight,
      unicodeRange: font.range,
    })
    document.fonts.add(face)
    promise = face.load().catch(() => {
      // Let the next visit try again rather than remember the failure.
      loading.delete(key)
      document.fonts.delete(face)
    })
    loading.set(key, promise)
  }
  return promise
}

export function loadFontSet(key: FontKey): Promise<unknown> {
  if (typeof FontFace === 'undefined') return Promise.resolve()
  return Promise.all(FONT_SETS[key].files.map(loadFile))
}

/**
 * Re-render once the fonts of a certificate are in: every line is measured with
 * them, so a certificate laid out earlier would keep the wrong breaks.
 */
export function useCertificateFonts(key: FontKey): boolean {
  const [ready, setReady] = useState<FontKey | null>(null)
  useEffect(() => {
    let current = true
    loadFontSet(key).then(() => { if (current) setReady(key) })
    return () => { current = false }
  }, [key])
  return ready === key
}

async function toDataUri(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Could not load ${url}`)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export { toDataUri }

/** The same fonts written into the file itself: an exported SVG can load nothing. */
export async function embeddedFontCss(key: FontKey): Promise<string> {
  const rules = await Promise.all(FONT_SETS[key].files.map(async (font) => {
    const data = await toDataUri(BASE + font.file)
    return `@font-face{font-family:'${font.family}';font-weight:${font.weight};unicode-range:${font.range};src:url(${data}) format('woff2');}`
  }))
  return rules.join('')
}
