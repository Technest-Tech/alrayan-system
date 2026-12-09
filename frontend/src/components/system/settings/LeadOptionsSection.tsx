'use client'
import { useState } from 'react'
import { CreditCard, Megaphone, Plus, Trash2, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLeadOptions, useUpdateLeadOptions, type LeadOption, type LeadOptionListKind } from '@/hooks/system/useLeadOptions'
import { ApiError } from '@/lib/system/api'
import { useI18n } from '@/lib/system/i18n'
import type { IconComponent } from '@/types/icon'

const ACCENT = 'rgb(var(--accent))'
const BORDER = 'rgb(var(--border-default, 229 233 240))'
const CARD = 'rgb(var(--surface-card, 255 255 255))'

const ICONS: Record<LeadOptionListKind, IconComponent> = {
  paymentMethods: CreditCard,
  leadSources:    Megaphone,
}

/**
 * A list of choices offered on a lead — payment methods or sources. Renaming a row keeps its id,
 * so every lead already using it shows the new name; a new row gets its id from the server.
 */
export function LeadOptionsSection({ kind }: { kind: LeadOptionListKind }) {
  const { t } = useI18n()
  const { data, isLoading } = useLeadOptions(kind)
  const { mutateAsync, isPending } = useUpdateLeadOptions(kind)
  const Icon = ICONS[kind]

  // Unsaved edits; null shows the saved list as it comes from the server.
  const [draft, setDraft] = useState<LeadOption[] | null>(null)
  const [saved, setSaved] = useState(false)
  const rows = draft ?? data ?? []

  const setName = (i: number, name: string) =>
    setDraft(rows.map((row, idx) => (idx === i ? { ...row, name } : row)))
  const addRow = () => setDraft([...rows, { id: '', name: '' }])
  const removeRow = (i: number) => setDraft(rows.filter((_, idx) => idx !== i))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const cleaned = rows.map(r => ({ ...r, name: r.name.trim() })).filter(r => r.name)
    try {
      await mutateAsync(cleaned)
      setDraft(null)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t(`${kind}.saveError`))
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-bold" style={{ color: 'rgb(15 23 42)' }}>
            {t(`${kind}.pageTitle`)}
          </h2>
          <span
            className="text-xs font-semibold px-2.5 py-1 rounded-full tabular-nums"
            style={{ background: 'rgb(var(--accent) / 0.10)', color: ACCENT }}
          >
            {rows.length}
          </span>
        </div>
        <button
          type="button"
          onClick={addRow}
          className="flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90"
          style={{ background: ACCENT }}
        >
          <Plus size={16} />
          <span className="hidden sm:inline">{t(`${kind}.add`)}</span>
        </button>
      </div>

      <p className="text-xs opacity-55" style={{ color: 'rgb(15 23 42)' }}>
        {t(`${kind}.hint`)}
      </p>

      <div className="rounded-2xl overflow-hidden" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
        {isLoading ? (
          [1, 2].map(i => (
            <div
              key={i}
              className="flex items-center gap-4 px-5 py-3.5"
              style={i === 1 ? undefined : { borderTop: `1px solid ${BORDER}` }}
            >
              <div className="w-10 h-10 rounded-xl animate-pulse" style={{ background: 'rgb(241 245 249)' }} />
              <div className="h-3 w-1/3 rounded animate-pulse" style={{ background: 'rgb(241 245 249)' }} />
            </div>
          ))
        ) : rows.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm" style={{ color: 'rgb(100 116 139)' }}>
            {t(`${kind}.empty`)}
          </div>
        ) : (
          rows.map((row, i) => (
            <div
              key={row.id || `new-${i}`}
              className="flex items-center gap-3 px-5 py-3"
              style={i === 0 ? undefined : { borderTop: `1px solid ${BORDER}` }}
            >
              <div
                className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0"
                style={{ background: 'rgb(var(--accent) / 0.10)', color: ACCENT }}
              >
                <Icon size={18} />
              </div>
              <input
                value={row.name}
                onChange={e => setName(i, e.target.value)}
                placeholder={t(`${kind}.namePlaceholder`)}
                maxLength={80}
                className="flex-1 min-w-0 rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[rgb(var(--accent))] transition-shadow"
                style={{ borderColor: BORDER, background: CARD }}
              />
              <button
                type="button"
                onClick={() => removeRow(i)}
                className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                title={t(`${kind}.deleteAction`)}
                aria-label={t(`${kind}.deleteAction`)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={isPending || isLoading}
          className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40 transition-opacity"
          style={{ background: ACCENT }}
        >
          {isPending ? t('common.saving') : t(`${kind}.save`)}
        </button>
        {saved && (
          <span className="flex items-center gap-1.5 text-sm font-medium text-green-600">
            <CheckCircle2 size={16} /> {t(`${kind}.saved`)}
          </span>
        )}
      </div>
    </form>
  )
}
