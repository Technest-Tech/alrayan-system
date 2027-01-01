'use client'
import Link from 'next/link'
import { MessageCircle, Baby, BookOpen, CalendarDays, Clock3, Globe, Mail, Package, Users } from 'lucide-react'
import { formatHours } from '@/lib/system/packageHours'
import type { Student, StudentStatus } from '@/types/system/student'
import type { MyStudent, PackageProgress } from '@/types/system/teacherStudent'
import { useI18n } from '@/lib/system/i18n'

// ── Avatar ────────────────────────────────────────────────────

const PALETTE = ['#0E7C5A', '#18483C', '#1E5AAB', '#7C3AED', '#B45309', '#BE185D', '#C05621']

export function avatarColor(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (name.charCodeAt(i) + ((h << 5) - h)) | 0
  return PALETTE[Math.abs(h) % PALETTE.length]
}

export function initials(name: string): string {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('')
}

// ── Helpers ───────────────────────────────────────────────────

function fmtEnrolled(dateStr: string | null): string {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function whatsappHref(raw: string): string {
  return `https://wa.me/${raw.replace(/\D/g, '')}`
}

// ── Stats bar ─────────────────────────────────────────────────

function StatsBar({ students }: { students: Student[] }) {
  const { t } = useI18n()
  const total     = students.length
  const active    = students.filter(s => s.status === 'active').length
  const trial     = students.filter(s => s.status === 'trial').length
  const paused    = students.filter(s => s.status === 'paused' || s.status === 'suspended').length
  const cancelled = students.filter(s => s.status === 'cancelled').length

  const border = 'rgb(var(--border-default, 229 233 240))'

  return (
    <div
      className="grid grid-cols-5 rounded-xl border mb-5 overflow-hidden text-center"
      style={{ borderColor: border, background: 'rgb(var(--surface-card, 255 255 255))' }}
    >
      {[
        { label: t('common.total'),     value: total,     color: 'rgb(11 31 58)' },
        { label: t('status.active'),    value: active,    color: 'rgb(14 124 90)' },
        { label: t('status.trial'),     value: trial,     color: 'rgb(30 90 171)' },
        { label: t('status.paused'),    value: paused,    color: 'rgb(154 113 23)' },
        { label: t('status.cancelled'), value: cancelled, color: 'rgb(107 114 128)' },
      ].map((item, i) => (
        <div
          key={item.label}
          className="py-3 px-2"
          style={i > 0 ? { borderLeft: `1px solid ${border}` } : {}}
        >
          <p className="text-lg font-bold leading-none" style={{ color: item.color }}>{item.value}</p>
          <p className="text-[11px] mt-1 font-medium" style={{ color: 'rgb(90 100 112)' }}>{item.label}</p>
        </div>
      ))}
    </div>
  )
}

// ── Current package ───────────────────────────────────────────

function PackageBlock({ pkg }: { pkg: PackageProgress | null }) {
  const { t } = useI18n()

  if (!pkg) {
    return (
      <DetailRow icon={<Package size={13} />}>
        <span className="italic" style={{ color: 'rgb(90 100 112)' }}>{t('teacher.students.noPackage')}</span>
      </DetailRow>
    )
  }

  return (
    <div className="rounded-xl px-3 py-2.5" style={{ background: 'rgb(14 124 90 / 0.06)' }}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'rgb(14 124 90)' }}>
          <Package size={13} />
          {t('teacher.students.packageNumber', { number: String(pkg.number) })}
        </span>
        <span className="tabular-nums font-medium" style={{ color: 'rgb(11 31 58)' }}>
          {t('teacher.students.usedOfTotal', { used: formatHours(pkg.used_hours), total: formatHours(pkg.hours) })}
        </span>
      </div>
      <PackageBar pkg={pkg} className="mt-2 h-1.5" />
      <div className="flex items-center justify-between gap-2 mt-2 text-[11px]" style={{ color: 'rgb(90 100 112)' }}>
        <span>{t(pkg.lessons_count === 1 ? 'teacher.students.lessonCountOne' : 'teacher.students.lessonCount', { count: String(pkg.lessons_count) })}</span>
        <span className="font-semibold">{t('teacher.students.hoursLeft', { hours: formatHours(pkg.remaining_hours) })}</span>
      </div>
    </div>
  )
}

export function PackageBar({ pkg, className = '' }: { pkg: PackageProgress; className?: string }) {
  const pct = pkg.hours > 0 ? Math.min(100, (pkg.used_hours / pkg.hours) * 100) : 0
  return (
    <div className={`rounded-full overflow-hidden ${className}`} style={{ background: 'rgb(14 124 90 / 0.15)' }}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'rgb(14 124 90)' }} />
    </div>
  )
}

// ── Single card ───────────────────────────────────────────────

/** Only My Students sends the package; the admin's teacher page lists plain students. */
type CardStudent = Student & Partial<Pick<MyStudent, 'current_package' | 'co_teachers'>>

function StudentCard({ student, profileBase }: { student: CardStudent; profileBase: string }) {
  const { t } = useI18n()
  const STATUS_CFG: Record<StudentStatus, { label: string; bg: string; color: string }> = {
    trial:     { label: t('status.trial'),     bg: 'rgb(30 90 171 / 0.10)',   color: 'rgb(30 90 171)'   },
    active:    { label: t('status.active'),    bg: 'rgb(14 124 90 / 0.10)',   color: 'rgb(14 124 90)'   },
    paused:    { label: t('status.paused'),    bg: 'rgb(154 113 23 / 0.10)',  color: 'rgb(154 113 23)'  },
    suspended: { label: t('status.suspended'), bg: 'rgb(220 38 38 / 0.10)',   color: 'rgb(220 38 38)'   },
    cancelled: { label: t('status.cancelled'), bg: 'rgb(107 114 128 / 0.10)', color: 'rgb(107 114 128)' },
  }
  const color   = avatarColor(student.name)
  const status  = STATUS_CFG[student.status]
  const isChild = student.student_type === 'child'
  const border  = 'rgb(var(--border-default, 229 233 240))'

  // Children rarely own a phone — fall back to the guardian's number, but say so.
  const waNumber   = student.whatsapp || student.guardian?.whatsapp || null
  const waIsProxy  = !student.whatsapp && !!student.guardian?.whatsapp

  return (
    <div
      className="relative rounded-2xl border flex flex-col overflow-hidden transition-shadow hover:shadow-md focus-within:shadow-md"
      style={{ background: 'rgb(var(--surface-card, 255 255 255))', borderColor: border }}
    >
      {/* ── Top: avatar + name + status ── */}
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center text-white text-sm font-bold select-none"
              style={{ background: color }}
            >
              {initials(student.name)}
            </div>
            {isChild && (
              <span
                className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center"
                style={{ background: 'rgb(14 124 90)', border: '2px solid #fff' }}
              >
                <Baby size={8} color="#fff" />
              </span>
            )}
          </div>

          {/* Name + sub-line */}
          <div className="min-w-0">
            {/* The link covers the whole card; the contact links below sit above it (z-10). */}
            <p className="font-semibold text-sm truncate" style={{ color: 'rgb(11 31 58)' }}>
              <Link href={`${profileBase}/${student.id}`} className="after:absolute after:inset-0 after:content-['']">
                {student.name}
              </Link>
            </p>
            {isChild && student.guardian?.name && (
              <p className="text-xs truncate mt-0.5" style={{ color: 'rgb(90 100 112)' }}>
                {`${t('teachers.guardianLabel')} ${student.guardian.name}`}
              </p>
            )}
            {/* Shared student: the package hours go down with the other teacher's lessons too. */}
            {!!student.co_teachers?.length && (
              <p className="flex items-center gap-1 text-xs mt-0.5 min-w-0" style={{ color: 'rgb(30 90 171)' }}>
                <Users size={11} className="shrink-0" />
                <span className="truncate">{t('teacher.students.sharedWith', { names: student.co_teachers.join(', ') })}</span>
              </p>
            )}
          </div>
        </div>

        {/* Status pill */}
        <span
          className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold"
          style={{ background: status.bg, color: status.color }}
        >
          {status.label}
        </span>
      </div>

      {/* ── Divider ── */}
      <div className="mx-5 border-t" style={{ borderColor: border }} />

      {/* ── Details ── */}
      <div className="px-5 py-4 space-y-2.5 flex-1">
        <DetailRow icon={<MessageCircle size={13} />}>
          {waNumber ? (
            <a
              href={whatsappHref(waNumber)}
              target="_blank"
              rel="noopener noreferrer"
              className="relative z-10 font-medium hover:underline"
              style={{ color: 'rgb(11 31 58)' }}
              dir="ltr"
            >
              {waNumber}
              {waIsProxy && (
                <span className="opacity-60 font-normal"> · {t('teachers.guardianNumber')}</span>
              )}
            </a>
          ) : (
            <span className="italic" style={{ color: 'rgb(203 211 222)' }}>{t('teachers.noWhatsapp')}</span>
          )}
        </DetailRow>

        <DetailRow icon={<Mail size={13} />}>
          {student.email ? (
            <a
              href={`mailto:${student.email}`}
              className="relative z-10 font-medium hover:underline break-all"
              style={{ color: 'rgb(11 31 58)' }}
              dir="ltr"
            >
              {student.email}
            </a>
          ) : (
            <span className="italic" style={{ color: 'rgb(203 211 222)' }}>{t('teachers.noEmail')}</span>
          )}
        </DetailRow>

        <DetailRow icon={<BookOpen size={13} />}>
          {student.course?.name
            ? <span className="font-medium" style={{ color: 'rgb(11 31 58)' }}>{student.course.name}</span>
            : <span className="italic" style={{ color: 'rgb(203 211 222)' }}>{t('teachers.noCourseAssigned')}</span>
          }
        </DetailRow>

        {student.current_package === undefined && (
          <DetailRow icon={<CalendarDays size={13} />}>
            <span style={{ color: 'rgb(11 31 58)' }}>
              <span className="font-semibold">{student.sessions_per_month}</span>
              <span className="opacity-60"> {t('teachers.sessionsPerMonthShort')} · </span>
              <span className="font-semibold">{student.session_duration_min}</span>
              <span className="opacity-60"> {t('teachers.minuteEach')}</span>
            </span>
          </DetailRow>
        )}

        <DetailRow icon={<Clock3 size={13} />}>
          <span style={{ color: 'rgb(90 100 112)' }}>
            {t('teachers.since')}{' '}
            <span className="font-medium" style={{ color: 'rgb(11 31 58)' }}>
              {fmtEnrolled(student.enrolled_at)}
            </span>
          </span>
        </DetailRow>

        <DetailRow icon={<Globe size={13} />}>
          <span style={{ color: 'rgb(90 100 112)' }}>
            <span className="font-medium" style={{ color: 'rgb(11 31 58)' }}>{student.country}</span>
            {student.timezone ? <span className="opacity-60"> · {student.timezone}</span> : null}
          </span>
        </DetailRow>

        {student.current_package !== undefined && <PackageBlock pkg={student.current_package} />}
      </div>

      {/* ── Divider ── */}
      <div className="mx-5 border-t" style={{ borderColor: border }} />

      {/* ── Actions ── */}
      <div className="flex items-center gap-2 px-5 py-3.5">
        {waNumber ? (
          <a
            href={whatsappHref(waNumber)}
            target="_blank"
            rel="noopener noreferrer"
            className="relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors hover:bg-black/5"
            style={{ borderColor: border, color: 'rgb(11 31 58)' }}
          >
            <MessageCircle size={13} style={{ color: 'rgb(37 211 102)' }} />
            {t('common.whatsapp')}
          </a>
        ) : (
          <span className="text-xs opacity-30 italic">{t('teachers.noWhatsapp')}</span>
        )}

        {student.email && (
          <a
            href={`mailto:${student.email}`}
            className="relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors hover:bg-black/5"
            style={{ borderColor: border, color: 'rgb(11 31 58)' }}
          >
            <Mail size={13} style={{ color: 'rgb(30 90 171)' }} />
            {t('common.email')}
          </a>
        )}

        {/* Part of the card-wide link above, so not a second link to the same page. */}
        <span className="ml-auto text-xs font-semibold" style={{ color: 'rgb(14 124 90)' }}>
          {t('teachers.contextViewProfile')} →
        </span>
      </div>
    </div>
  )
}

function DetailRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span style={{ color: 'rgb(14 124 90)', opacity: 0.7, flexShrink: 0 }}>{icon}</span>
      <span className="text-xs leading-snug">{children}</span>
    </div>
  )
}

// ── Main export ───────────────────────────────────────────────

interface Props {
  students: CardStudent[]
  isLoading: boolean
  /** Where a card leads: `${profileBase}/{id}`. The default is the admin's student page. */
  profileBase?: string
  /** Show the built-in Total/Active/… stats bar (default true). Turn off when the
   *  parent renders its own interactive filter tabs. */
  showStats?: boolean
}

export function TeacherStudentCards({ students, isLoading, profileBase = '/students', showStats = true }: Props) {
  const { t } = useI18n()
  const border = 'rgb(var(--border-default, 229 233 240))'

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-56 rounded-2xl animate-pulse"
            style={{ background: 'rgb(var(--surface-card-2, 248 250 252))', borderColor: border }}
          />
        ))}
      </div>
    )
  }

  if (students.length === 0) {
    return (
      <div
        className="rounded-2xl border py-16 flex flex-col items-center gap-3 text-center"
        style={{ borderColor: border, background: 'rgb(var(--surface-card, 255 255 255))' }}
      >
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ background: 'rgb(14 124 90 / 0.08)' }}
        >
          <BookOpen size={22} style={{ color: 'rgb(14 124 90)' }} />
        </div>
        <div>
          <p className="font-semibold" style={{ color: 'rgb(11 31 58)' }}>{t('teachers.noStudentsYet')}</p>
          <p className="text-sm mt-1" style={{ color: 'rgb(90 100 112)' }}>
            {t('teachers.noStudentsHint')}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div>
      {showStats && <StatsBar students={students} />}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {students.map(s => <StudentCard key={s.id} student={s} profileBase={profileBase} />)}
      </div>
    </div>
  )
}
