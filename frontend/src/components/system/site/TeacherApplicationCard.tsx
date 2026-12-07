'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import {
  Award, Baby, Briefcase, ChevronDown, ExternalLink, Globe2, Mail, MapPin, MessageCircle, Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  useDeleteTeacherApplication,
  useUpdateTeacherApplication,
} from '@/hooks/system/useTeacherApplications'
import {
  APPLICATION_STATUSES,
  type ApplicationLanguage,
  type ApplicationStatus,
  type ApplicationSubject,
  type TeacherApplicationRow as Application,
} from '@/types/system/teacherApplication'

const CARD_STYLE = {
  background: 'rgb(var(--surface-card))',
  border: '1px solid rgb(var(--border-default))',
}

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  new: 'New',
  reviewing: 'Reviewing',
  interview: 'Interview',
  accepted: 'Accepted',
  rejected: 'Rejected',
}

/** Each step's colour, from the system status palette. */
export const STATUS_TONE: Record<ApplicationStatus, string> = {
  new: '--status-info',
  reviewing: '--status-warning',
  interview: '--accent',
  accepted: '--status-success',
  rejected: '--status-neutral',
}

export const SUBJECT_LABEL: Record<ApplicationSubject, string> = {
  quran: 'Quran recitation',
  tajweed: 'Tajweed',
  hifz: 'Hifz (memorisation)',
  arabic: 'Arabic',
  islamic_studies: 'Islamic studies',
}

const LANGUAGE_LABEL: Record<ApplicationLanguage, string> = {
  arabic: 'Arabic',
  french: 'French',
  english: 'English',
  other: 'Other',
}

function StatusPill({ status }: { status: ApplicationStatus }) {
  const tone = STATUS_TONE[status]
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold"
      style={{ color: `rgb(var(${tone}))`, background: `rgb(var(${tone}) / 0.12)` }}
    >
      {STATUS_LABEL[status]}
    </span>
  )
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="inline-flex items-center rounded-md px-2 py-0.5 text-xs"
      style={{ background: 'rgb(var(--surface-card-2))', border: '1px solid rgb(var(--border-default))' }}
    >
      {children}
    </span>
  )
}

/** wa.me wants the full international number as bare digits. */
function whatsappHref(phone: string): string | null {
  const digits = phone.replace(/\D/g, '')
  return digits.length >= 8 ? `https://wa.me/${digits}` : null
}

function yesNo(value: boolean | null): string {
  if (value === null) return '—'
  return value ? 'Yes' : 'No'
}

export function TeacherApplicationCard({ application }: { application: Application }) {
  const update = useUpdateTeacherApplication()
  const remove = useDeleteTeacherApplication()
  const [open, setOpen] = useState(application.status === 'new')
  const [notes, setNotes] = useState(application.admin_notes ?? '')

  const wa = whatsappHref(application.phone)
  const submitted = new Date(application.created_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  const notesChanged = notes !== (application.admin_notes ?? '')

  async function setStatus(status: ApplicationStatus) {
    try {
      await update.mutateAsync({ id: application.id, status })
      toast.success(`${application.name} moved to ${STATUS_LABEL[status]}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change the status')
    }
  }

  async function saveNotes() {
    const cleaned = notes.trim()
    try {
      await update.mutateAsync({ id: application.id, admin_notes: cleaned || null })
      setNotes(cleaned)
      toast.success('Notes saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the notes')
    }
  }

  async function destroy() {
    if (!confirm(`Delete the application from ${application.name}? This cannot be undone.`)) return
    try {
      await remove.mutateAsync(application.id)
      toast.success('Application deleted')
    } catch {
      toast.error('Could not delete the application')
    }
  }

  return (
    <li className="rounded-2xl" style={CARD_STYLE}>
      {/* ── Summary row ── */}
      <div className="flex flex-wrap items-start gap-3 p-4">
        <div
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
          style={{ background: 'rgb(var(--surface-card-2))' }}
          aria-hidden="true"
        >
          {application.name.charAt(0).toUpperCase()}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{application.name}</p>
            <StatusPill status={application.status} />
            {application.gender && (
              <span className="text-xs opacity-60">{application.gender === 'female' ? 'Female' : 'Male'}</span>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs opacity-60">
            <span className="font-mono">{application.reference}</span>
            <span>{submitted}</span>
            {application.country && (
              <span className="inline-flex items-center gap-1"><MapPin className="size-3" />{application.country}</span>
            )}
            {application.locale && <span>Form in {application.locale.toUpperCase()}</span>}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {application.subjects.map((s) => <Chip key={s}>{SUBJECT_LABEL[s] ?? s}</Chip>)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={application.status}
            onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
            disabled={update.isPending}
            className="h-9 rounded-md px-2 text-sm"
            style={CARD_STYLE}
            aria-label={`Status of ${application.name}'s application`}
          >
            {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            Details
            <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </Button>
        </div>
      </div>

      {/* ── Details ── */}
      {open && (
        <div className="grid gap-5 border-t p-4 lg:grid-cols-[1fr_320px]" style={{ borderColor: 'rgb(var(--border-default))' }}>
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Briefcase className="size-4 opacity-50" aria-hidden="true" />
                <dt className="opacity-60">Experience</dt>
                <dd className="font-medium">
                  {application.years_experience === null ? '—' : `${application.years_experience} yr${application.years_experience === 1 ? '' : 's'}`}
                </dd>
              </div>
              <div className="flex items-center gap-2">
                <Award className="size-4 opacity-50" aria-hidden="true" />
                <dt className="opacity-60">Ijazah</dt>
                <dd className="font-medium">{yesNo(application.has_ijazah)}</dd>
              </div>
              <div className="flex items-center gap-2">
                <Baby className="size-4 opacity-50" aria-hidden="true" />
                <dt className="opacity-60">Teaches children</dt>
                <dd className="font-medium">{yesNo(application.teaches_children)}</dd>
              </div>
              <div className="flex items-center gap-2">
                <Globe2 className="size-4 opacity-50" aria-hidden="true" />
                <dt className="opacity-60">Speaks</dt>
                <dd className="font-medium">
                  {application.languages.map((l) => LANGUAGE_LABEL[l] ?? l).join(', ')}
                </dd>
              </div>
            </dl>

            {application.qualifications && (
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide opacity-60">Qualifications</p>
                <p className="whitespace-pre-line text-sm">{application.qualifications}</p>
              </div>
            )}

            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide opacity-60">About them</p>
              <p className="whitespace-pre-line text-sm">{application.message}</p>
            </div>

            {application.cv_url && (
              <a
                href={application.cv_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-2"
                style={{ color: 'rgb(var(--status-info))' }}
              >
                <ExternalLink className="size-4" aria-hidden="true" /> CV / recitation sample
              </a>
            )}
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5 text-sm">
              <a href={`mailto:${application.email}`} className="flex items-center gap-2 hover:underline">
                <Mail className="size-4 opacity-50" aria-hidden="true" />{application.email}
              </a>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:underline">
                  <MessageCircle className="size-4 opacity-50" aria-hidden="true" />{application.phone}
                </a>
              ) : (
                <p className="flex items-center gap-2">
                  <MessageCircle className="size-4 opacity-50" aria-hidden="true" />{application.phone}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={`notes-${application.id}`} className="mb-1 block text-xs font-medium uppercase tracking-wide opacity-60">
                Internal notes
              </label>
              <Textarea
                id={`notes-${application.id}`}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                placeholder="Interview date, impressions, next step…"
              />
              <div className="mt-2 flex items-center gap-2">
                <Button type="button" size="sm" onClick={saveNotes} disabled={!notesChanged || update.isPending}>
                  Save notes
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={destroy}
                  disabled={remove.isPending}
                  className="ml-auto"
                >
                  <Trash2 className="size-4" /> Delete
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}
