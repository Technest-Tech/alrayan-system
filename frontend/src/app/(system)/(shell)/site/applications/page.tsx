'use client'

import { useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { PageHeader } from '@/components/system/primitives/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  STATUS_LABEL,
  STATUS_TONE,
  SUBJECT_LABEL,
  TeacherApplicationCard,
} from '@/components/system/site/TeacherApplicationCard'
import {
  useTeacherApplicationStats,
  useTeacherApplications,
} from '@/hooks/system/useTeacherApplications'
import {
  APPLICATION_STATUSES,
  APPLICATION_SUBJECTS,
  type TeacherApplicationFilters,
} from '@/types/system/teacherApplication'

const CARD_STYLE = {
  background: 'rgb(var(--surface-card))',
  border: '1px solid rgb(var(--border-default))',
}

export default function TeacherApplicationsPage() {
  const [filters, setFilters] = useState<TeacherApplicationFilters>({ page: 1 })
  const [search, setSearch] = useState('')

  const { data: page, isLoading } = useTeacherApplications(filters)
  const { data: stats } = useTeacherApplicationStats()

  const applications = page?.data ?? []

  /** Changing any filter goes back to page 1. */
  function setFilter(patch: Partial<TeacherApplicationFilters>) {
    setFilters((prev) => ({ ...prev, ...patch, page: 1 }))
  }

  return (
    <>
      <PageHeader
        title="Teacher applications"
        description="People who applied through “Join us as a teacher” on the website. Move each one through the hiring steps and keep notes."
      />

      {/* ── One tile per step; clicking a tile filters the list to it ── */}
      {stats && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <button
            type="button"
            onClick={() => setFilter({ status: null })}
            className="rounded-2xl p-4 text-left transition-shadow hover:shadow-sm"
            style={{ ...CARD_STYLE, outline: !filters.status ? '2px solid rgb(var(--accent))' : undefined }}
          >
            <p className="text-xs font-medium uppercase tracking-wide opacity-60">All</p>
            <p className="mt-1.5 text-2xl font-semibold tabular">{stats.total}</p>
          </button>
          {APPLICATION_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter({ status: filters.status === s ? null : s })}
              className="rounded-2xl p-4 text-left transition-shadow hover:shadow-sm"
              style={{ ...CARD_STYLE, outline: filters.status === s ? `2px solid rgb(var(${STATUS_TONE[s]}))` : undefined }}
              aria-pressed={filters.status === s}
            >
              <p className="text-xs font-medium uppercase tracking-wide" style={{ color: `rgb(var(${STATUS_TONE[s]}))` }}>
                {STATUS_LABEL[s]}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular">{stats.by_status[s] ?? 0}</p>
            </button>
          ))}
        </div>
      )}

      {/* ── Filters ── */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form
          className="relative"
          onSubmit={(e) => { e.preventDefault(); setFilter({ search: search.trim() || null }) }}
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 opacity-40" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, email, phone, reference…"
            className="w-64 pl-8"
            aria-label="Search applications"
          />
        </form>

        <select
          value={filters.subject ?? ''}
          onChange={(e) => setFilter({ subject: (e.target.value || null) as TeacherApplicationFilters['subject'] })}
          className="h-9 rounded-md px-2 text-sm"
          style={CARD_STYLE}
          aria-label="Filter by subject"
        >
          <option value="">All subjects</option>
          {APPLICATION_SUBJECTS.map((s) => <option key={s} value={s}>{SUBJECT_LABEL[s]}</option>)}
        </select>

        <select
          value={filters.gender ?? ''}
          onChange={(e) => setFilter({ gender: (e.target.value || null) as TeacherApplicationFilters['gender'] })}
          className="h-9 rounded-md px-2 text-sm"
          style={CARD_STYLE}
          aria-label="Filter by gender"
        >
          <option value="">Women and men</option>
          <option value="female">Women</option>
          <option value="male">Men</option>
        </select>
      </div>

      {isLoading && !page ? (
        <p className="text-sm opacity-60">Loading…</p>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl p-10 text-center" style={CARD_STYLE}>
          <UserPlus className="mx-auto size-6 opacity-30" aria-hidden="true" />
          <p className="mt-2 text-sm opacity-60">
            {stats?.total ? 'No applications match these filters.' : 'No applications yet. They appear here as soon as someone sends the form on the website.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {applications.map((application) => (
            <TeacherApplicationCard key={application.id} application={application} />
          ))}
        </ul>
      )}

      {/* ── Pagination ── */}
      {page && page.last_page > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="opacity-60">
            Page {page.current_page} of {page.last_page} · {page.total} applications
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page.current_page <= 1}
              onClick={() => setFilters((p) => ({ ...p, page: (p.page ?? 1) - 1 }))}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page.current_page >= page.last_page}
              onClick={() => setFilters((p) => ({ ...p, page: (p.page ?? 1) + 1 }))}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
