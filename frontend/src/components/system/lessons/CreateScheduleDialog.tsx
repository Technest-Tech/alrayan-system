'use client'
import { useState } from 'react'
import { X, Plus, Trash2, RotateCw } from 'lucide-react'
import { toast } from 'sonner'
import { useCreateLessonSchedule, useUpdateLessonSchedule } from '@/hooks/system/useLessons'
import { useSubjectOptions } from '@/hooks/system/useCourses'
import { MultiSelect } from '@/components/system/primitives/MultiSelect'
import { useTeachers } from '@/hooks/system/useTeachers'
import { useStudents } from '@/hooks/system/useStudents'
import { useMyStudents } from '@/hooks/system/useMyStudents'
import { useSystemUser } from '@/components/system/shell/SystemShell'
import type { LessonSchedule, ScheduleSlot } from '@/types/system/lesson'
import { SearchableSelect } from './SearchableSelect'
import { SCHEDULE_DURATION_OPTIONS, formatLessonDuration } from '@/lib/system/lessonDuration'
import { browserTimezone, localDateKey } from '@/lib/system/localDate'
import { useI18n } from '@/lib/system/i18n'

/* ── Design tokens ────────────────────────────────────────── */
const BORDER   = 'rgb(var(--border-default,229 233 240))'
const NAVY     = 'rgb(11 31 58)'
const MUTED    = 'rgb(90 100 112)'
const TEAL_50  = '#F0FDFA'
const TEAL_100 = '#CCFBF1'
const TEAL_400 = '#2DD4BF'
const TEAL_600 = '#0d9488'

const inp      = 'w-full px-3 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#0d9488] transition-shadow bg-white'
const inpStyle = { borderColor: BORDER }

/* ── Decorative section card ─────────────────────────────── */
function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="relative rounded-2xl p-5" style={{ background: TEAL_50, border: `1px solid ${TEAL_100}` }}>
      {(['top-2.5 left-3', 'top-2.5 right-3', 'bottom-2.5 left-3', 'bottom-2.5 right-3'] as const).map(pos => (
        <span key={pos} className={`absolute ${pos} select-none pointer-events-none leading-none`} style={{ color: TEAL_400, fontSize: 13 }}>◇</span>
      ))}
      <div className="flex items-center gap-2 mb-5">
        <div className="flex-1 h-px" style={{ background: `linear-gradient(to right, transparent, ${TEAL_100})` }} />
        <div className="flex items-center gap-2 shrink-0">
          <span style={{ color: TEAL_400, fontSize: 11, lineHeight: 1 }}>✦</span>
          <span className="text-sm font-semibold tracking-wide" style={{ color: NAVY }}>{title}</span>
          <span style={{ color: TEAL_400, fontSize: 11, lineHeight: 1 }}>✦</span>
        </div>
        <div className="flex-1 h-px" style={{ background: `linear-gradient(to left, transparent, ${TEAL_100})` }} />
      </div>
      {children}
    </div>
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-medium block mb-1.5" style={{ color: MUTED }}>
        {label}{required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
      {children}
    </div>
  )
}

/* ── Constants ───────────────────────────────────────────── */
const DAY_KEYS = ['days.sun', 'days.mon', 'days.tue', 'days.wed', 'days.thu', 'days.fri', 'days.sat']

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, '0')
  const m = i % 2 === 0 ? '00' : '30'
  return `${h}:${m}`
})

const RECURRENCE_OPTIONS: { value: LessonSchedule['recurrence']; key: string }[] = [
  { value: 'none',          key: 'lessons.schedule.recurrenceNone'        },
  { value: 'weekly',        key: 'lessons.schedule.recurrenceWeekly'      },
  { value: 'biweekly',      key: 'lessons.schedule.recurrenceBiweekly'    },
  { value: 'every_4_weeks', key: 'lessons.schedule.recurrenceEvery4Weeks' },
  { value: 'custom',        key: 'lessons.schedule.recurrenceCustom'      },
]

interface SchedulePrefill {
  date?: string
  startTime?: string
  durationMinutes?: number
  teacherId?: number
  studentId?: number
}

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSuccess?: () => void
  schedule?: LessonSchedule          // edit mode
  prefill?: SchedulePrefill          // pre-fill from a calendar drag-select
}

function newSlot(): Omit<ScheduleSlot, 'id'> {
  return { day_of_week: 1, start_time: '18:00', duration_minutes: 60 }
}

export function CreateScheduleDialog({ open, onOpenChange, onSuccess, schedule, prefill }: Props) {
  const { t } = useI18n()
  // A logged-in teacher can only schedule for themselves + their own students.
  const user = useSystemUser()
  const isTeacher = user?.role === 'teacher'
  const myTeacherId = user?.teacher_id ?? null

  const { data: subjects = [] } = useSubjectOptions()
  const { data: teachersData }  = useTeachers({}, { enabled: !isTeacher })
  const { data: adminStudentsData } = useStudents({ per_page: 500 }, { enabled: !isTeacher })
  const { data: myStudents }        = useMyStudents({ enabled: isTeacher })
  const teachers = teachersData?.data ?? []
  const students = isTeacher ? (myStudents ?? []) : (adminStudentsData?.data ?? [])

  const createSchedule = useCreateLessonSchedule()
  const updateSchedule = useUpdateLessonSchedule()
  const isEdit = !!schedule

  // Seeded once from props — the parent mounts this dialog fresh each time it opens.
  const [teacherId,  setTeacherId]  = useState(() => schedule ? String(schedule.teacher_id) : prefill?.teacherId ? String(prefill.teacherId) : isTeacher && myTeacherId ? String(myTeacherId) : '')
  const [studentId,  setStudentId]  = useState(() => schedule ? String(schedule.student_id) : prefill?.studentId ? String(prefill.studentId) : '')
  const [subjectIds, setSubjectIds] = useState<string[]>(() => (schedule?.subject_ids ?? []).map(String))
  // Retired subjects stay listed while a lesson still carries them.
  const subjectOptions = subjects
    .filter(s => s.is_active_for_system || subjectIds.includes(String(s.id)))
    .map(s => ({ value: String(s.id), label: s.name }))

  const [recurrence, setRecurrence] = useState<LessonSchedule['recurrence']>(() => schedule?.recurrence ?? 'weekly')
  const [startDate,  setStartDate]  = useState(() => schedule ? schedule.start_date.slice(0, 10) : (prefill?.date ?? localDateKey(new Date())))
  const [slots,      setSlots]      = useState<Omit<ScheduleSlot, 'id'>[]>(() => {
    if (schedule && schedule.slots.length) {
      return schedule.slots.map(s => ({ day_of_week: s.day_of_week, start_time: s.start_time.slice(0, 5), duration_minutes: s.duration_minutes }))
    }
    if (prefill) {
      const dow = prefill.date ? new Date(`${prefill.date}T00:00`).getDay() : 1
      return [{ day_of_week: dow, start_time: prefill.startTime ?? '18:00', duration_minutes: prefill.durationMinutes ?? 60 }]
    }
    return [newSlot()]
  })

  function addSlot()        { setSlots(p => [...p, newSlot()]) }
  function removeSlot(i: number) { setSlots(p => p.filter((_, j) => j !== i)) }
  function updateSlot(i: number, field: keyof Omit<ScheduleSlot, 'id'>, value: string | number) {
    setSlots(p => p.map((s, j) => j === i
      ? { ...s, [field]: field === 'day_of_week' || field === 'duration_minutes' ? Number(value) : value }
      : s
    ))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!teacherId || !studentId || !startDate || !slots.length) {
      toast.error(t('lessons.schedule.toastRequiredFields'))
      return
    }
    const payload = {
      teacher_id: Number(teacherId),
      student_id: Number(studentId),
      subject_ids: subjectIds.map(Number),
      recurrence,
      start_date: startDate,
      slots,
    }
    try {
      if (isEdit && schedule) {
        await updateSchedule.mutateAsync({ id: schedule.id, ...payload })
        toast.success(t('lessons.schedule.toastUpdated'))
      } else {
        await createSchedule.mutateAsync({ ...payload, timezone: browserTimezone() })
        toast.success(t('lessons.schedule.toastCreated'))
      }
      onSuccess?.()
      onOpenChange(false)
    } catch {
      toast.error(t('lessons.schedule.toastError'))
    }
  }

  if (!open) return null

  return (
    <>
      {/* Backdrop */}
      <div aria-hidden="true" className="fixed inset-0 bg-black/40 z-50" onClick={() => onOpenChange(false)} />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl"
          style={{ background: '#fff', boxShadow: '0 24px 64px rgb(0 0 0 / 0.2)' }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-6 py-4 border-b sticky top-0 bg-white z-10"
            style={{ borderColor: BORDER }}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: TEAL_50 }}>
                <RotateCw size={14} style={{ color: TEAL_600 }} />
              </div>
              <h2 className="text-base font-semibold" style={{ color: NAVY }}>{isEdit ? t('lessons.schedule.editTitle') : t('lessons.schedule.createTitle')}</h2>
            </div>
            <button onClick={() => onOpenChange(false)} className="p-1.5 rounded-lg hover:bg-black/5 transition-colors" aria-label={t('lessons.close')}>
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">

            {/* ── Participants ─────────────────────────────── */}
            <SectionCard title={t('lessons.form.sectionParticipants')}>
              <div className="grid grid-cols-3 gap-3">
                <Field label={t('common.teacher')} required>
                  {isTeacher ? (
                    <div className={inp} style={{ ...inpStyle, background: '#f8fafc', color: NAVY }}>{user?.name}</div>
                  ) : (
                    <SearchableSelect
                      options={teachers.map(tc => ({ value: String(tc.id), label: tc.name ?? t('lessons.teacherFallback', { id: String(tc.id) }) }))}
                      value={teacherId}
                      onChange={setTeacherId}
                      placeholder={t('lessons.selectPlaceholder')}
                    />
                  )}
                </Field>
                <Field label={t('lessons.form.fieldStudent')} required>
                  <SearchableSelect
                    options={students.map(s => ({ value: String(s.id), label: s.name }))}
                    value={studentId}
                    onChange={setStudentId}
                    placeholder={t('lessons.selectPlaceholder')}
                  />
                </Field>
                <Field label={t('lessons.form.fieldSubjects')}>
                  <MultiSelect
                    options={subjectOptions}
                    value={subjectIds}
                    onChange={setSubjectIds}
                    placeholder={subjectOptions.length === 0
                      ? t('lessons.form.subjectsNone')
                      : t('lessons.form.subjectsPlaceholder')}
                  />
                </Field>
              </div>
            </SectionCard>

            {/* ── Schedule (time slots) ────────────────────── */}
            <SectionCard title={t('lessons.form.sectionSchedule')}>
              <div className="space-y-2.5">
                {slots.map((slot, i) => (
                  <div
                    key={i}
                    className="rounded-xl border p-3"
                    style={{ borderColor: TEAL_100, background: '#fff' }}
                  >
                    {/* Row labels */}
                    <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 mb-1.5">
                      <p className="text-xs font-medium" style={{ color: MUTED }}>{t('lessons.schedule.dayOfWeek')}</p>
                      <p className="text-xs font-medium" style={{ color: MUTED }}>{t('lessons.schedule.startTime')}</p>
                      <p className="text-xs font-medium" style={{ color: MUTED }}>{t('common.duration')}</p>
                      <div />
                    </div>
                    {/* Row inputs */}
                    <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center">
                      <SearchableSelect
                        options={DAY_KEYS.map((dayKey, idx) => ({ value: String(idx), label: t(dayKey) }))}
                        value={String(slot.day_of_week)}
                        onChange={v => updateSlot(i, 'day_of_week', v)}
                      />

                      <SearchableSelect
                        options={TIME_OPTIONS.map(opt => ({ value: opt, label: opt }))}
                        value={slot.start_time}
                        onChange={v => updateSlot(i, 'start_time', v)}
                      />

                      <select
                        className="px-2.5 py-2 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#0d9488] bg-white"
                        style={{ borderColor: BORDER }}
                        value={slot.duration_minutes}
                        onChange={e => updateSlot(i, 'duration_minutes', e.target.value)}
                      >
                        {SCHEDULE_DURATION_OPTIONS.map(d => <option key={d} value={d}>{formatLessonDuration(d, t)}</option>)}
                      </select>

                      {slots.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeSlot(i)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition-colors"
                          aria-label={t('lessons.schedule.removeSlot')}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <div className="w-7" />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addSlot}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium transition-opacity hover:opacity-75"
                style={{ color: TEAL_600 }}
              >
                <Plus size={14} />
                {t('lessons.schedule.addSlot')}
              </button>
            </SectionCard>

            {/* ── Recurrence ───────────────────────────────── */}
            <SectionCard title={t('lessons.schedule.sectionRecurrence')}>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <Field label={t('lessons.schedule.startDate')} required>
                  <input
                    type="date"
                    className={inp}
                    style={inpStyle}
                    value={startDate}
                    onChange={e => setStartDate(e.target.value)}
                  />
                </Field>
                <Field label={t('lessons.schedule.recurring')}>
                  <select
                    className={inp}
                    style={inpStyle}
                    value={recurrence}
                    onChange={e => setRecurrence(e.target.value as LessonSchedule['recurrence'])}
                  >
                    {RECURRENCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                  </select>
                </Field>
              </div>

              {/* Recurrence visual hint */}
              <div
                className="rounded-xl px-4 py-3 flex items-center gap-2.5"
                style={{ background: '#fff', border: `1px solid ${TEAL_100}` }}
              >
                <RotateCw size={14} style={{ color: TEAL_400, flexShrink: 0 }} />
                <p className="text-xs" style={{ color: MUTED }}>
                  {recurrence === 'none'
                    ? t('lessons.schedule.hintNone')
                    : recurrence === 'weekly'
                    ? t('lessons.schedule.hintWeekly')
                    : recurrence === 'biweekly'
                    ? t('lessons.schedule.hintBiweekly')
                    : recurrence === 'every_4_weeks'
                    ? t('lessons.schedule.hintEvery4Weeks')
                    : t('lessons.schedule.hintCustom')}
                </p>
              </div>
            </SectionCard>

            {/* ── Actions ──────────────────────────────────── */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-5 py-2.5 rounded-xl text-sm font-medium border hover:bg-black/5 transition-colors"
                style={{ borderColor: BORDER, color: NAVY }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={createSchedule.isPending || updateSchedule.isPending}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ background: TEAL_600 }}
              >
                {(createSchedule.isPending || updateSchedule.isPending) ? t('common.saving') : isEdit ? t('lessons.schedule.updateSchedule') : t('lessons.schedule.createSchedule')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  )
}
