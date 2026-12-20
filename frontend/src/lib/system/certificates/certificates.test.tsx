import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Dome } from '@/components/system/certificates/templates/Dome'
import { Illumination } from '@/components/system/certificates/templates/Illumination'
import { Mihrab } from '@/components/system/certificates/templates/Mihrab'
import type { Certificate } from '@/types/system/certificate'
import {
  defaultDesign, defaultWording, FONT_KEYS, formatDay, formatHijriDay, MOTIF_KEYS, readDesign, SAMPLES, TEMPLATE_KEYS,
  type CertificateDesign,
} from './design'
import {
  changeLanguage, changeType, draftOf, isReadable, missingFrom, newDraft, payloadOf, switchTemplate, templateOf, withPlaceholders,
} from './draft'
import { fileStem, pdfFromJpeg } from './export'
import { FONT_SETS } from './fonts'
import { extractInk } from './images'
import { stack, wrapEvenly } from './layout'

const TEMPLATES = { mihrab: Mihrab, illumination: Illumination, dome: Dome }

describe('wording', () => {
  it('follows the type and the language', () => {
    const draft = changeLanguage(changeType(newDraft('mihrab', {}), 'hifz_milestone'), 'en')
    expect(draft.design.content.heading).toBe('Certificate of Memorization')
    expect(draft.design.content.arabicTitle).toBe('شهادة حفظ')
    expect(draft.design.content.teacherRole).toBe('Teacher')
  })

  it('never replaces a text someone has rewritten', () => {
    const draft = newDraft('mihrab', {})
    draft.design.content.heading = 'Bravo !'
    const next = changeLanguage(changeType(draft, 'ijazah'), 'en')
    expect(next.design.content.heading).toBe('Bravo !')
    expect(next.design.content.lead).toBe(defaultWording('ijazah', 'en').lead)
  })
})

describe('switching template', () => {
  it('keeps what was typed and takes the rest from the new template', () => {
    const custom = defaultDesign('dome')
    custom.content.directorName = 'Yusuf Al-Najjar'
    custom.theme.font = 'modern'

    const draft = newDraft('mihrab', {})
    draft.design.content.studentName = 'Maryam Haddad'
    const next = switchTemplate(draft, 'dome', { dome: custom })

    expect(next.design.content.studentName).toBe('Maryam Haddad')
    expect(next.design.content.directorName).toBe('Yusuf Al-Najjar')
    expect(next.design.theme.font).toBe('modern')
  })

  it('gives a template back the look it had', () => {
    const draft = newDraft('mihrab', {})
    draft.design.theme.colors = { ...draft.design.theme.colors, primary: '#123456' }
    const back = switchTemplate(switchTemplate(draft, 'dome', {}), 'mihrab', {})
    expect(back.design.theme.colors.primary).toBe('#123456')
  })
})

describe('stored designs', () => {
  it('completes one whose empty texts came back as null', () => {
    const design = readDesign('dome', { language: 'en', theme: { font: 'script' }, content: { heading: 'Well done', note: null, directorSignature: null } })
    expect(design.content.heading).toBe('Well done')
    expect(design.content.note).toBe('')
    expect(design.content.intro).toBe('This certifies that')
    expect(design.theme.font).toBe('script')
    expect(design.theme.show.number).toBe(true)
  })

  it('falls back when an option no longer exists', () => {
    const design = readDesign('dome', { theme: { font: 'gone' as never, motif: 'gone' as never } })
    expect(design.theme.font).toBe('flared')
    expect(design.theme.motif).toBe('star')
  })

  it('saves a template without the student, worded for any type', () => {
    const draft = changeType(newDraft('illumination', {}), 'ijazah')
    Object.assign(draft.design.content, { studentName: 'Maryam', achievement: 'Juz Amma', teacherName: 'Ibrahim', directorName: 'Yusuf' })
    const { content, language } = templateOf(draft)
    expect(content).toMatchObject({ studentName: '', achievement: '', teacherName: '', directorName: 'Yusuf' })
    expect(content.heading).toBe(defaultWording('course_completion', language).heading)
  })

  it('draws a certificate issued before designs were stored', () => {
    const draft = draftOf({
      id: 4, certificate_number: 'CRT-2026-00004', type: 'hifz_milestone', template: null, design: null, title: 'Juz Amma',
      description: null, issued_on: '2026-06-06', is_revoked: false, revoked_at: null, student: { id: 9, name: 'Maryam Haddad' },
      course: null, teacher: { id: 2, name: 'Ibrahim Mansour' }, issued_by: null, created_at: '',
    } satisfies Certificate)
    expect(draft.template).toBe('mihrab')
    expect(draft.design.content).toMatchObject({ studentName: 'Maryam Haddad', achievement: 'Juz Amma', teacherName: 'Ibrahim Mansour', note: '' })
  })
})

describe('issuing', () => {
  it('names what is missing in the order of the form', () => {
    const draft = newDraft('mihrab', {})
    expect(missingFrom(draft, true)).toEqual(['studentId', 'studentName', 'achievement'])
    draft.design.content.studentName = 'Maryam'
    draft.design.content.achievement = 'Juz Amma'
    expect(missingFrom(draft, false)).toEqual([])
  })

  it('records what the certificate says', () => {
    const draft = { ...newDraft('mihrab', {}), studentId: '7' }
    draft.design.content.achievement = ' Juz Amma '
    draft.design.content.note = ''
    expect(payloadOf(draft)).toMatchObject({ student_id: 7, teacher_id: null, title: 'Juz Amma', description: null, template: 'mihrab' })
  })
})

describe('every template', () => {
  const complete = (design: CertificateDesign) => withPlaceholders(design, { ...SAMPLES.en, directorName: 'Yusuf Al-Najjar' })

  for (const template of TEMPLATE_KEYS) {
    it(`${template} prints every text, in each font and ornament`, () => {
      const Template = TEMPLATES[template]
      for (const font of FONT_KEYS) {
        for (const motif of MOTIF_KEYS) {
          const design = complete(defaultDesign(template, 'course_completion', 'en'))
          Object.assign(design.theme, { font, motif })
          const svg = renderToStaticMarkup(<svg><Template design={design} issuedOn="2026-12-20" number="CRT-2026-00012" uid="t" /></svg>)
          for (const text of ['Certificate of Completion', 'شهادة إتمام', 'Maryam Haddad', 'Ibrahim Mansour', 'Yusuf Al-Najjar', '20 December 2026', 'CRT-2026-00012']) {
            expect(svg).toContain(text)
          }
          expect(svg).not.toMatch(/NaN|undefined|Infinity/)
        }
      }
    })
  }

  it('has its own colours readable from the start', () => {
    for (const template of TEMPLATE_KEYS) expect(isReadable(template, defaultDesign(template).theme)).toBe(true)
    const washedOut = defaultDesign('mihrab').theme
    washedOut.colors = { ...washedOut.colors, primary: '#F5E9C8' }
    expect(isReadable('mihrab', washedOut)).toBe(false)
  })
})

describe('layout', () => {
  const font = FONT_SETS.flared.text

  it('leaves no word alone on the last line', () => {
    const text = 'In recognition of steady attendance, careful practice and good manners throughout the whole course.'
    const lines = wrapEvenly(text, font, 16, 700)
    expect(lines.join(' ')).toBe(text)
    expect(lines).toHaveLength(2)
    expect(lines[1].split(' ').length).toBeGreaterThan(3)
  })

  it('shrinks long wording instead of running into the signatures', () => {
    const blocks = stack([{ text: 'word '.repeat(220), font, size: 20, fill: '#000', gap: 0 }], { width: 600, top: 100, bottom: 400 })
    expect(blocks[0].bottom).toBeLessThanOrEqual(400.5)
  })
})

describe('signature photos', () => {
  it('removes grey paper and finds the ink', () => {
    const [width, height] = [40, 20]
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < pixels.length; i += 4) pixels.set([205, 202, 195, 255], i)
    for (let x = 10; x < 30; x++) pixels.set([25, 30, 80, 255], (8 * width + x) * 4)

    expect(extractInk(pixels, width, height)).toEqual({ left: 10, top: 8, right: 29, bottom: 8 })
    expect(pixels[3]).toBe(0)
    expect(pixels[(8 * width + 15) * 4 + 3]).toBe(255)
  })

  it('says so when there is nothing on the paper', () => {
    expect(extractInk(new Uint8ClampedArray(400).fill(240), 10, 10)).toBeNull()
  })
})

describe('files', () => {
  it('builds a PDF whose index points at its objects', async () => {
    const blob = pdfFromJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 3508, 2480, 'CRT-2026-00012 Élodie')
    const bytes = await new Promise<Uint8Array>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
      reader.readAsArrayBuffer(blob)
    })
    const text = Array.from(bytes, (b) => String.fromCharCode(b)).join('')
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    const table = Number(/startxref\n(\d+)/.exec(text)![1])
    expect(text.slice(table, table + 4)).toBe('xref')
    const offsets = [...text.slice(table).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]))
    expect(offsets).toHaveLength(6)
    offsets.forEach((offset, i) => expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true))
  })

  it('names the file after the certificate and the student', () => {
    expect(fileStem('CRT-2026-00012', 'Maryam / Haddad')).toBe('CRT-2026-00012 Maryam Haddad')
    expect(fileStem(null, '')).toBe('certificate')
  })
})

describe('dates', () => {
  it('are written in the language of the certificate', () => {
    expect(formatDay('2026-12-20', 'en')).toBe('20 December 2026')
    expect(formatDay('2026-12-20', 'fr')).toBe('20 décembre 2026')
    expect(formatHijriDay('2026-12-20', 'en')).toMatch(/^\d+ Rajab 1448 AH$/)
    expect(formatDay('', 'en')).toBe('')
  })
})
