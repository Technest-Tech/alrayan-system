import type { Certificate, CertificateType } from '@/types/system/certificate'
import type { CertificatePayload, SavedTemplates } from '@/hooks/system/useCertificates'
import { certificateBrand } from './brand'
import { contrast, mix } from './color'
import {
  isTemplateKey, readDesign, rewordContent, toTemplateDesign,
  type CertificateContent, type CertificateDesign, type CertificateLanguage, type CertificateTheme,
  type ContentField, type TemplateKey,
} from './design'

/** What the designer edits: a design plus the details that go in the records. */
export interface CertificateDraft {
  template: TemplateKey
  type: CertificateType
  issuedOn: string
  studentId: string
  teacherId: string
  courseId: string
  design: CertificateDesign
  /** The look given to each template so far, so comparing two of them loses nothing. */
  themes: Partial<Record<TemplateKey, CertificateTheme>>
}

/** Templates are written for a completed course, then reworded for other types. */
const BASE_TYPE: CertificateType = 'course_completion'

export function today(): string {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** The template as the academy has set it up, in the type and language asked for. */
function templateDesign(
  template: TemplateKey, saved: SavedTemplates, type: CertificateType, language?: CertificateLanguage,
): CertificateDesign {
  const design = readDesign(template, saved[template])
  const target = language ?? design.language
  return {
    ...design,
    language: target,
    content: rewordContent(design.content, { type: BASE_TYPE, language: design.language }, { type, language: target }),
  }
}

export function newDraft(template: TemplateKey, saved: SavedTemplates): CertificateDraft {
  return {
    template,
    type: BASE_TYPE,
    issuedOn: today(),
    studentId: '',
    teacherId: '',
    courseId: '',
    design: templateDesign(template, saved, BASE_TYPE),
    themes: {},
  }
}

/** What the person typed moves to the new template; everything else is the template's own. */
export function switchTemplate(draft: CertificateDraft, to: TemplateKey, saved: SavedTemplates): CertificateDraft {
  if (to === draft.template) return draft
  const { language } = draft.design
  const before = templateDesign(draft.template, saved, draft.type, language).content
  const after = templateDesign(to, saved, draft.type, language)
  const content = { ...draft.design.content }
  for (const field of Object.keys(content) as ContentField[]) {
    if (content[field] === before[field]) Object.assign(content, { [field]: after.content[field] })
  }
  const themes = { ...draft.themes, [draft.template]: draft.design.theme }
  return { ...draft, template: to, themes, design: { language, theme: themes[to] ?? after.theme, content } }
}

export function changeType(draft: CertificateDraft, type: CertificateType): CertificateDraft {
  const { language, content } = draft.design
  return {
    ...draft,
    type,
    design: { ...draft.design, content: rewordContent(content, { type: draft.type, language }, { type, language }) },
  }
}

export function changeLanguage(draft: CertificateDraft, language: CertificateLanguage): CertificateDraft {
  const { content } = draft.design
  return {
    ...draft,
    design: {
      ...draft.design,
      language,
      content: rewordContent(content, { type: draft.type, language: draft.design.language }, { type: draft.type, language }),
    },
  }
}

/**
 * The drawing of an issued certificate. One issued before designs were stored has
 * only its records, so it is drawn with the first template from those.
 */
export function draftOf(certificate: Certificate): CertificateDraft {
  const template = isTemplateKey(certificate.template) ? certificate.template : 'mihrab'
  let design: CertificateDesign
  if (certificate.design) {
    design = readDesign(template, certificate.design)
  } else {
    design = templateDesign(template, {}, certificate.type, certificateBrand.language)
    design.content = {
      ...design.content,
      studentName: certificate.student?.name ?? '',
      achievement: certificate.title,
      note: certificate.description ?? '',
      teacherName: certificate.teacher?.name ?? '',
    }
  }
  return {
    template,
    type: certificate.type,
    issuedOn: certificate.issued_on,
    studentId: String(certificate.student?.id ?? ''),
    teacherId: String(certificate.teacher?.id ?? ''),
    courseId: String(certificate.course?.id ?? ''),
    design,
    themes: {},
  }
}

/** The draft as a template: its look and wording, worded for the base type, without the student. */
export function templateOf(draft: CertificateDraft): CertificateDesign {
  const { language, content } = draft.design
  return toTemplateDesign({
    ...draft.design,
    content: rewordContent(content, { type: draft.type, language }, { type: BASE_TYPE, language }),
  })
}

export function payloadOf(draft: CertificateDraft): CertificatePayload {
  return {
    student_id: Number(draft.studentId),
    teacher_id: draft.teacherId ? Number(draft.teacherId) : null,
    course_id: draft.courseId ? Number(draft.courseId) : null,
    type: draft.type,
    title: draft.design.content.achievement.trim(),
    description: draft.design.content.note.trim() || null,
    issued_on: draft.issuedOn,
    template: draft.template,
    design: draft.design,
  }
}

export type DraftProblem = 'studentId' | 'studentName' | 'achievement' | 'issuedOn'

/** What still has to be filled in, in the order the form shows it. */
export function missingFrom(draft: CertificateDraft, needsStudent: boolean): DraftProblem[] {
  const { content } = draft.design
  const problems: DraftProblem[] = []
  if (needsStudent && !draft.studentId) problems.push('studentId')
  if (!content.studentName.trim()) problems.push('studentName')
  if (!content.achievement.trim()) problems.push('achievement')
  if (!draft.issuedOn) problems.push('issuedOn')
  return problems
}

/** Stand-ins for what is still empty, so the preview always shows a whole certificate. */
export function withPlaceholders(
  design: CertificateDesign, stand: Pick<CertificateContent, 'studentName' | 'achievement'> & Partial<CertificateContent>,
): CertificateDesign {
  const content = { ...design.content }
  for (const [field, text] of Object.entries(stand)) {
    if (!content[field as ContentField]) Object.assign(content, { [field]: text })
  }
  return { ...design, content }
}

/** Whether the colours chosen leave every text of the template easy to read. */
export function isReadable(template: TemplateKey, theme: CertificateTheme): boolean {
  const { paper, ink, primary, accent } = theme.colors
  const pairs = template === 'dome'
    ? [[paper, primary], [mix(accent, '#FFFFFF', 0.25), primary]]
    : [[mix(ink, paper, 0.28), paper], [primary, paper]]
  return pairs.every(([text, ground]) => contrast(text, ground) >= 3.5)
}
