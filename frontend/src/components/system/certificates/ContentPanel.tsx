'use client'
import { useState } from 'react'
import { SearchableSelect } from '@/components/system/lessons/SearchableSelect'
import { useCourses } from '@/hooks/system/useCourses'
import { useStudents } from '@/hooks/system/useStudents'
import { useTeachers } from '@/hooks/system/useTeachers'
import { changeLanguage, changeType, type CertificateDraft, type DraftProblem } from '@/lib/system/certificates/draft'
import type { CertificateLanguage, ContentField } from '@/lib/system/certificates/design'
import { readSignature } from '@/lib/system/certificates/images'
import { useI18n } from '@/lib/system/i18n'
import { CERTIFICATE_TYPES, type CertificateType } from '@/types/system/certificate'
import { Choices, ImagePicker, INPUT_CLASS, Labelled, Section, TextField } from './fields'

interface Props {
  mode: 'issue' | 'edit' | 'template'
  draft: CertificateDraft
  onChange: (draft: CertificateDraft) => void
  problems: DraftProblem[]
}

export function ContentPanel({ mode, draft, onChange, problems }: Props) {
  const { t } = useI18n()
  const { content } = draft.design

  const setContent = (changes: Partial<typeof content>) =>
    onChange({ ...draft, design: { ...draft.design, content: { ...content, ...changes } } })
  const problem = (field: DraftProblem) => (problems.includes(field) ? t(`certificates.problems.${field}`) : undefined)

  const text = (field: Exclude<ContentField, 'directorSignature' | 'teacherSignature'>, maxLength: number, extra: { rows?: number; rtl?: boolean; hint?: string; problem?: string } = {}) => (
    <TextField
      id={`cert-${field}`} label={t(`certificates.fields.${field}`)} value={content[field]} maxLength={maxLength}
      onChange={(value) => setContent({ [field]: value })} {...extra}
    />
  )

  return (
    <>
      {mode !== 'template' && (
        <Section>
          <People mode={mode} draft={draft} onChange={onChange} studentProblem={problem('studentId')} />
          {text('studentName', 160, { problem: problem('studentName') })}
          {text('achievement', 255, { hint: t('certificates.fields.achievementHint'), problem: problem('achievement') })}
          <div className="grid grid-cols-2 gap-3">
            <Labelled label={t('certificates.fields.type')} htmlFor="cert-type">
              <select
                id="cert-type" value={draft.type} className={INPUT_CLASS}
                onChange={(e) => onChange(changeType(draft, e.target.value as CertificateType))}
              >
                {CERTIFICATE_TYPES.map((type) => <option key={type} value={type}>{t(`certificates.types.${type}`)}</option>)}
              </select>
            </Labelled>
            <TextField
              id="cert-issuedOn" type="date" label={t('certificates.fields.issuedOn')} value={draft.issuedOn}
              onChange={(issuedOn) => onChange({ ...draft, issuedOn })} problem={problem('issuedOn')}
            />
          </div>
        </Section>
      )}

      <Section title={t('certificates.fields.wording')}>
        <Choices<CertificateLanguage>
          label={t('certificates.fields.language')} value={draft.design.language}
          options={[
            { value: 'en', label: t('certificates.languages.en') },
            { value: 'fr', label: t('certificates.languages.fr') },
          ]}
          onChange={(language) => onChange(changeLanguage(draft, language))}
        />
        {text('heading', 120)}
        {text('arabicTitle', 120, { rtl: true })}
        {text('intro', 160)}
        {text('lead', 200)}
        {text('note', 600, { rows: 3 })}
        {text('footer', 120)}
      </Section>

      <Section title={t('certificates.fields.signatures')}>
        {mode !== 'template' && text('teacherName', 120)}
        {text('teacherRole', 120)}
        {mode !== 'template' && <SignatureImage value={content.teacherSignature} onChange={(teacherSignature) => setContent({ teacherSignature })} />}
        <div className="border-t border-dashed border-[rgb(var(--border-default))] pt-4">{text('directorName', 120)}</div>
        {text('directorRole', 120)}
        <SignatureImage value={content.directorSignature} onChange={(directorSignature) => setContent({ directorSignature })} />
      </Section>
    </>
  )
}

/** Picking a student fills in what the records already know about them. */
function People({ mode, draft, onChange, studentProblem }: {
  mode: 'issue' | 'edit'; draft: CertificateDraft; onChange: Props['onChange']; studentProblem?: string
}) {
  const { t } = useI18n()
  const { data: studentPage } = useStudents({ per_page: 500 }, { enabled: mode === 'issue' })
  const { data: teacherPage } = useTeachers({ per_page: 200 })
  const { data: courses = [] } = useCourses()
  const students = studentPage?.data ?? []
  const teachers = teacherPage?.data ?? []

  function apply(changes: Partial<CertificateDraft>, content: Partial<CertificateDraft['design']['content']>) {
    onChange({ ...draft, ...changes, design: { ...draft.design, content: { ...draft.design.content, ...content } } })
  }

  /** The course fills "awarded for" until someone writes something else there. */
  function achievementFor(courseName: string | undefined) {
    const current = draft.design.content.achievement
    const previous = courses.find((c) => String(c.id) === draft.courseId)?.name
    return !current || current === previous ? { achievement: courseName ?? '' } : {}
  }

  function pickStudent(id: string) {
    const student = students.find((s) => String(s.id) === id)
    if (!student) return
    const teacher = student.assigned_teacher
    apply(
      { studentId: id, teacherId: teacher ? String(teacher.id) : draft.teacherId, courseId: student.course ? String(student.course.id) : draft.courseId },
      {
        studentName: student.name,
        ...(teacher?.name ? { teacherName: teacher.name } : {}),
        ...(student.course ? achievementFor(student.course.name) : {}),
      },
    )
  }

  return (
    <>
      {mode === 'issue' && (
        <Labelled label={t('certificates.fields.student')} problem={studentProblem}>
          <SearchableSelect
            options={students.map((s) => ({ value: String(s.id), label: s.name }))}
            value={draft.studentId} onChange={pickStudent} placeholder={t('certificates.fields.studentPick')}
          />
        </Labelled>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Labelled label={t('certificates.fields.course')}>
          <SearchableSelect
            options={courses.map((c) => ({ value: String(c.id), label: c.name }))} value={draft.courseId} clearable
            placeholder={t('certificates.fields.coursePick')}
            onChange={(courseId) => apply({ courseId }, courseId ? achievementFor(courses.find((c) => String(c.id) === courseId)?.name) : {})}
          />
        </Labelled>
        <Labelled label={t('certificates.fields.teacher')}>
          <SearchableSelect
            options={teachers.map((teacher) => ({ value: String(teacher.id), label: teacher.name ?? '—' }))} value={draft.teacherId} clearable
            placeholder={t('certificates.fields.teacherPick')}
            onChange={(teacherId) => {
              const name = teachers.find((teacher) => String(teacher.id) === teacherId)?.name
              apply({ teacherId }, name ? { teacherName: name } : {})
            }}
          />
        </Labelled>
      </div>
    </>
  )
}

function SignatureImage({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const { t } = useI18n()
  const [failed, setFailed] = useState(false)

  async function pick(file: File) {
    try {
      onChange(await readSignature(file))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {value && (
          // eslint-disable-next-line @next/next/no-img-element -- a data URI has nothing to optimise
          <img src={value} alt="" className="h-9 max-w-28 rounded-md border border-[rgb(var(--border-default))] bg-white object-contain px-1.5 py-1" />
        )}
        <ImagePicker label={t(value ? 'certificates.fields.changeSignature' : 'certificates.fields.addSignature')} onPick={pick} />
        {value && (
          <button type="button" onClick={() => onChange(null)} className="cursor-pointer px-1 text-xs underline underline-offset-2 opacity-70 hover:opacity-100">
            {t('certificates.fields.removeImage')}
          </button>
        )}
      </div>
      {failed
        ? <p className="mt-1.5 text-xs text-red-600" role="alert">{t('certificates.problems.image')}</p>
        : !value && <p className="mt-1.5 text-xs opacity-60">{t('certificates.fields.signatureHint')}</p>}
    </div>
  )
}
