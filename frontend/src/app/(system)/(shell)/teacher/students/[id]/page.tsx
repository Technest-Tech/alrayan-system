'use client'
import { use, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  BookOpen, CalendarClock, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Globe, History,
  Mail, MessageCircle, Package, UserRound, UserX, Users,
} from 'lucide-react'
import { EmptyState } from '@/components/system/primitives/EmptyState'
import { StudentStatusBadge } from '@/components/system/students/StudentStatusBadge'
import {
  PackageBar, avatarColor, initials, whatsappHref,
} from '@/components/system/teachers/TeacherStudentCards'
import { useMyStudent, useMyStudentLessons } from '@/hooks/system/useMyStudents'
import { ApiError } from '@/lib/system/api'
import { useI18n } from '@/lib/system/i18n'
import { formatLessonDuration } from '@/lib/system/lessonDuration'
import { STATUS_KEY, STATUS_PILL } from '@/lib/system/lessonStatus'
import { formatHours } from '@/lib/system/packageHours'
import type { MyStudentProfile, PackageProgress, StudentHistoryLesson } from '@/types/system/teacherStudent'

const BORDER = 'rgb(var(--border-default, 229 233 240))'
const CARD   = 'rgb(var(--surface-card, 255 255 255))'
const SOFT   = 'rgb(var(--surface-card-2, 248 250 252))'
const NAVY   = 'rgb(11 31 58)'
const MUTED  = 'rgb(90 100 112)'
const GREEN  = 'rgb(14 124 90)'

/** Dates on the viewer's own clock, in the panel's language. */
function useDates() {
  const { locale } = useI18n()
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB'
  return {
    day:  (iso: string) => new Date(iso).toLocaleDateString(tag, { day: 'numeric', month: 'short', year: 'numeric' }),
    full: (iso: string) => new Date(iso).toLocaleString(tag, {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }),
  }
}

export default function TeacherStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useI18n()
  const id = Number(use(params).id) || 0
  const { data: student, isLoading, error, refetch } = useMyStudent(id)
  const missing = !id || (error instanceof ApiError && error.status === 404)

  return (
    <div className="space-y-5">
      <Link
        href="/teacher/students"
        className="inline-flex items-center gap-1 text-sm font-medium hover:opacity-70 transition-opacity"
        style={{ color: MUTED }}
      >
        <ChevronLeft size={16} />
        {t('users.teacherMyStudents')}
      </Link>

      {student ? (
        <>
          <Header student={student} />
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            <CurrentPackage pkg={student.current_package} />
            <Overview student={student} />
          </div>
          {student.packages.length > 0 && <Packages packages={student.packages} />}
          <LessonHistory student={student} />
        </>
      ) : missing ? (
        <Panel>
          <EmptyState icon={UserX} title={t('teacher.student.notFound')} description={t('teacher.student.notFoundHint')} />
        </Panel>
      ) : isLoading ? (
        <div className="space-y-5 animate-pulse">
          {['h-32', 'h-56', 'h-64'].map(h => (
            <div key={h} className={`${h} rounded-2xl`} style={{ background: SOFT }} />
          ))}
        </div>
      ) : (
        <Panel><LoadError onRetry={() => refetch()} /></Panel>
      )}
    </div>
  )
}

/* ── Building blocks ───────────────────────────────────────── */

function Panel({ title, icon, aside, className = '', children }: {
  title?: string; icon?: ReactNode; aside?: ReactNode; className?: string; children: ReactNode
}) {
  return (
    <section className={`rounded-2xl border overflow-hidden ${className}`} style={{ background: CARD, borderColor: BORDER }}>
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b" style={{ borderColor: BORDER }}>
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: NAVY }}>
            <span style={{ color: GREEN }}>{icon}</span>
            {title}
          </h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <EmptyState
      title={t('teacher.student.loadFailed')}
      action={
        <button
          onClick={onRetry}
          className="px-4 py-2 rounded-lg border text-xs font-semibold hover:bg-black/5 transition-colors"
          style={{ borderColor: BORDER, color: NAVY }}
        >
          {t('teacher.student.retry')}
        </button>
      }
    />
  )
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <span className="shrink-0" style={{ color: GREEN, opacity: 0.7 }}>{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  )
}

function Figure({ label, value, color = NAVY }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl px-3 py-3 text-center" style={{ background: SOFT }}>
      <p className="text-xl font-bold leading-none tabular-nums" style={{ color }}>{value}</p>
      <p className="text-[11px] mt-1.5 font-medium" style={{ color: MUTED }}>{label}</p>
    </div>
  )
}

/* ── Who the student is ────────────────────────────────────── */

function Header({ student }: { student: MyStudentProfile }) {
  const { t } = useI18n()
  const { day } = useDates()
  // Children rarely own a phone — fall back to the guardian's number, but say so.
  const whatsapp  = student.whatsapp || student.guardian?.whatsapp || null
  const isProxied = !student.whatsapp && !!whatsapp

  return (
    <Panel>
      <div className="flex items-start gap-4 p-5">
        <div
          className="w-14 h-14 shrink-0 rounded-2xl flex items-center justify-center text-white text-lg font-bold select-none"
          style={{ background: avatarColor(student.name) }}
        >
          {initials(student.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="text-lg font-semibold leading-tight" style={{ color: NAVY }}>{student.name}</h1>
            <StudentStatusBadge status={student.status} />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3 text-xs" style={{ color: MUTED }}>
            {student.student_type === 'child' && student.guardian?.name && (
              <Fact icon={<UserRound size={13} />}>{t('teachers.guardianLabel')} {student.guardian.name}</Fact>
            )}
            <Fact icon={<BookOpen size={13} />}>{student.course?.name ?? t('teachers.noCourseAssigned')}</Fact>
            {whatsapp && (
              <Fact icon={<MessageCircle size={13} />}>
                <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  <span dir="ltr">{whatsapp}</span>
                  {isProxied && ` · ${t('teachers.guardianNumber')}`}
                </a>
              </Fact>
            )}
            {student.email && (
              <Fact icon={<Mail size={13} />}>
                <a href={`mailto:${student.email}`} className="hover:underline" dir="ltr">{student.email}</a>
              </Fact>
            )}
            <Fact icon={<Globe size={13} />}>{[student.country, student.timezone].filter(Boolean).join(' · ')}</Fact>
            {student.enrolled_at && (
              <Fact icon={<CalendarDays size={13} />}>{t('teachers.since')} {day(student.enrolled_at)}</Fact>
            )}
          </div>
          {/* Shared student: explains why the package hours move without this teacher's lessons. */}
          {!!student.co_teachers?.length && (
            <p className="flex items-start gap-1.5 mt-3 text-xs" style={{ color: 'rgb(30 90 171)' }}>
              <Users size={13} className="shrink-0 mt-px" />
              <span>{t('teacher.students.sharedPackageHint', { names: student.co_teachers.join(', ') })}</span>
            </p>
          )}
        </div>
      </div>
    </Panel>
  )
}

/* ── Where they stand ──────────────────────────────────────── */

function CurrentPackage({ pkg }: { pkg: PackageProgress | null }) {
  const { t } = useI18n()

  return (
    <Panel
      className="lg:col-span-3"
      title={t('teacher.student.currentPackage')}
      icon={<Package size={15} />}
      aside={pkg && (
        <span className="text-sm font-semibold" style={{ color: GREEN }}>
          {t('teacher.students.packageNumber', { number: String(pkg.number) })}
        </span>
      )}
    >
      {pkg ? (
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Figure label={t('teacher.student.total')}     value={formatHours(pkg.hours)} />
            <Figure label={t('teacher.student.used')}      value={formatHours(pkg.used_hours)} />
            <Figure label={t('teacher.student.remaining')} value={formatHours(pkg.remaining_hours)} color={GREEN} />
          </div>
          <PackageBar pkg={pkg} className="h-2.5" />
          <p className="text-xs" style={{ color: MUTED }}>
            {t(pkg.lessons_count === 1 ? 'teacher.students.lessonCountOne' : 'teacher.students.lessonCount', { count: String(pkg.lessons_count) })}
          </p>
        </div>
      ) : (
        <EmptyState title={t('teacher.students.noPackage')} description={t('teacher.student.noPackageHint')} />
      )}
    </Panel>
  )
}

function Overview({ student }: { student: MyStudentProfile }) {
  const { t } = useI18n()
  const { full } = useDates()
  const { stats, next_lesson: next } = student

  return (
    <Panel className="lg:col-span-2" title={t('teacher.student.overview')} icon={<CalendarClock size={15} />}>
      <div className="p-5 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Figure label={t('teacher.student.lessonsTaken')} value={String(stats.lessons_taken)} />
          <Figure label={t('teacher.student.hoursTaken')}   value={formatHours(stats.hours_taken)} />
          <Figure label={t('teacher.student.absences')}     value={String(stats.absences)} />
          <Figure label={t('teacher.student.cancelled')}    value={String(stats.cancelled)} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs pt-1">
          <span style={{ color: MUTED }}>{t('teacher.student.nextLesson')}</span>
          <span className="font-semibold" style={{ color: next ? NAVY : MUTED }}>
            {next
              ? `${full(next.scheduled_at)} · ${formatLessonDuration(next.duration_minutes, t)}`
              : t('teacher.student.noNextLesson')}
          </span>
        </div>
      </div>
    </Panel>
  )
}

/* ── Every package ─────────────────────────────────────────── */

const STATE: Record<PackageProgress['state'], { key: string; bg: string; color: string }> = {
  completed: { key: 'teacher.student.stateCompleted', bg: 'rgb(107 114 128 / 0.10)', color: 'rgb(107 114 128)' },
  current:   { key: 'teacher.student.stateCurrent',   bg: 'rgb(14 124 90 / 0.10)',   color: GREEN },
  upcoming:  { key: 'teacher.student.stateUpcoming',  bg: 'rgb(30 90 171 / 0.10)',   color: 'rgb(30 90 171)' },
}

function Packages({ packages }: { packages: PackageProgress[] }) {
  const { t } = useI18n()
  const { day } = useDates()
  const columns = ['package', 'total', 'used', 'remaining', 'lessons', 'period']

  return (
    <Panel title={t('teacher.student.packages')} icon={<Package size={15} />}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead style={{ background: SOFT }}>
            <tr>
              {columns.map(c => (
                <th key={c} className="px-5 py-2.5 text-left text-xs font-medium" style={{ color: MUTED }}>{t(`teacher.student.${c}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...packages].reverse().map(p => (
              <tr key={p.id} className="border-t" style={{ borderColor: BORDER, color: NAVY }}>
                <td className="px-5 py-3">
                  <span className="font-semibold mr-2.5 tabular-nums">#{p.number}</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: STATE[p.state].bg, color: STATE[p.state].color }}>
                    {t(STATE[p.state].key)}
                  </span>
                </td>
                <td className="px-5 py-3 tabular-nums">{formatHours(p.hours)}</td>
                <td className="px-5 py-3 tabular-nums">{formatHours(p.used_hours)}</td>
                <td className="px-5 py-3 tabular-nums">{formatHours(p.remaining_hours)}</td>
                <td className="px-5 py-3 tabular-nums">{p.lessons_count}</td>
                <td className="px-5 py-3 text-xs" style={{ color: MUTED }}>
                  {p.first_lesson_at && p.last_lesson_at ? `${day(p.first_lesson_at)} – ${day(p.last_lesson_at)}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

/* ── Every past lesson ─────────────────────────────────────── */

function LessonHistory({ student }: { student: MyStudentProfile }) {
  const { t } = useI18n()
  const [page, setPage]           = useState(1)
  const [packageId, setPackageId] = useState<number | null>(null)
  const { data, isLoading, refetch } = useMyStudentLessons(student.id, { page, packageId })

  const lessons  = data?.data ?? []
  const lastPage = data?.meta.last_page ?? 1

  return (
    <Panel
      title={t('teacher.student.history')}
      icon={<History size={15} />}
      aside={student.packages.length > 1 && (
        <select
          value={packageId ?? ''}
          onChange={e => { setPackageId(Number(e.target.value) || null); setPage(1) }}
          aria-label={t('teacher.student.package')}
          className="px-2.5 py-1.5 rounded-lg border text-xs font-medium outline-none focus:ring-2 focus:ring-[rgb(14,124,90)]"
          style={{ borderColor: BORDER, background: CARD, color: NAVY }}
        >
          <option value="">{t('teacher.student.allPackages')}</option>
          {[...student.packages].reverse().map(p => (
            <option key={p.id} value={p.id}>{t('teacher.students.packageNumber', { number: String(p.number) })}</option>
          ))}
        </select>
      )}
    >
      {isLoading ? (
        <div className="h-48 m-5 rounded-xl animate-pulse" style={{ background: SOFT }} />
      ) : !data ? (
        <LoadError onRetry={() => refetch()} />
      ) : lessons.length === 0 ? (
        <EmptyState icon={BookOpen} title={t('teacher.student.noLessons')} description={t('teacher.student.noLessonsHint')} />
      ) : (
        <ul>
          {lessons.map(l => (
            <LessonRow key={l.id} lesson={l} showPackage={student.packages.length > 0} />
          ))}
        </ul>
      )}

      {lastPage > 1 && (
        <div className="flex items-center justify-center gap-2 px-5 py-3 border-t text-xs font-medium" style={{ borderColor: BORDER, color: MUTED }}>
          <button
            onClick={() => setPage(p => p - 1)}
            disabled={page <= 1}
            aria-label={t('common.prev')}
            className="p-1.5 rounded-lg hover:bg-black/5 disabled:opacity-30 transition-colors"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="tabular-nums">{t('teacher.student.pageOf', { page: String(page), total: String(lastPage) })}</span>
          <button
            onClick={() => setPage(p => p + 1)}
            disabled={page >= lastPage}
            aria-label={t('common.next')}
            className="p-1.5 rounded-lg hover:bg-black/5 disabled:opacity-30 transition-colors"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </Panel>
  )
}

function LessonRow({ lesson, showPackage }: { lesson: StudentHistoryLesson; showPackage: boolean }) {
  const { t } = useI18n()
  const { full } = useDates()
  const [open, setOpen] = useState(false)
  const pill = STATUS_PILL[lesson.status]

  const report = [
    { label: t('teacher.student.evaluation'),     text: lesson.evaluation },
    { label: t('lessons.form.fieldContent'),      text: lesson.content },
    { label: t('lessons.form.fieldHomework'),     text: lesson.homework },
    { label: t('common.notes'),                   text: lesson.notes },
  ].filter(r => r.text?.trim())

  return (
    <li className="border-t first:border-t-0" style={{ borderColor: BORDER }}>
      <button
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-black/[0.02] transition-colors"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium" style={{ color: NAVY }}>{full(lesson.scheduled_at)}</p>
          <p className="text-xs mt-0.5 truncate" style={{ color: MUTED }}>
            {[formatLessonDuration(lesson.duration_minutes, t), lesson.subject, lesson.teacher_name].filter(Boolean).join(' · ')}
          </p>
        </div>
        {showPackage && lesson.packages.length > 0 && (
          <span className="hidden sm:inline text-xs tabular-nums shrink-0" style={{ color: MUTED }}>
            {lesson.packages.map(p => `#${p.number} · ${formatHours(p.hours)}`).join('  +  ')}
          </span>
        )}
        <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ background: pill.bg, color: pill.color }}>
          {t(STATUS_KEY[lesson.status])}
        </span>
        <ChevronDown size={15} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} style={{ color: MUTED }} />
      </button>

      {open && (
        <div className="px-5 pb-4">
          <dl className="rounded-xl p-4 space-y-3 text-sm" style={{ background: SOFT }}>
            {report.length === 0 && <p className="text-xs italic" style={{ color: MUTED }}>{t('teacher.student.noReport')}</p>}
            {report.map(r => (
              <div key={r.label}>
                <dt className="text-xs font-medium" style={{ color: MUTED }}>{r.label}</dt>
                <dd className="mt-0.5 whitespace-pre-line break-words" style={{ color: NAVY }} dir="auto">{r.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </li>
  )
}
