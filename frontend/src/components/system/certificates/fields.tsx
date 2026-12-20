'use client'
import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const CARD_STYLE = {
  background: 'rgb(var(--surface-card))',
  border: '1px solid rgb(var(--border-default))',
}

export const INPUT_CLASS =
  'w-full rounded-xl border border-[rgb(var(--border-default))] bg-white px-3 py-2 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[rgb(var(--status-success))] aria-invalid:border-red-400'

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-[rgb(var(--border-default))] px-5 py-5 first:border-t-0">
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

export function Labelled({ label, htmlFor, problem, hint, children }: {
  label: string; htmlFor?: string; problem?: string; hint?: string; children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium opacity-70">{label}</label>
      {children}
      {problem
        ? <p className="mt-1 text-xs text-red-600" role="alert">{problem}</p>
        : hint && <p className="mt-1 text-xs opacity-60">{hint}</p>}
    </div>
  )
}

interface TextProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  maxLength?: number
  rows?: number
  type?: 'text' | 'date'
  rtl?: boolean
  problem?: string
  hint?: string
}

export function TextField({ id, label, value, onChange, maxLength, rows, type = 'text', rtl, problem, hint }: TextProps) {
  const shared = {
    id, value, maxLength, dir: rtl ? 'rtl' : undefined, 'aria-invalid': !!problem, className: INPUT_CLASS,
  }
  return (
    <Labelled label={label} htmlFor={id} problem={problem} hint={hint}>
      {rows
        ? <textarea {...shared} rows={rows} onChange={(e) => onChange(e.target.value)} />
        : <input {...shared} type={type} onChange={(e) => onChange(e.target.value)} />}
    </Labelled>
  )
}

/** A short row of exclusive choices. */
export function Choices<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void
}) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-medium opacity-70">{label}</legend>
      <div className="flex gap-1 rounded-xl p-1" style={{ background: 'rgb(var(--surface-bg))' }}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex flex-1 cursor-pointer items-center justify-center rounded-lg px-2 py-1.5 text-center text-xs font-medium transition-colors',
              'has-focus-visible:outline-2 has-focus-visible:outline-[rgb(var(--status-success))]',
              option.value === value ? 'bg-white shadow-sm' : 'opacity-60 hover:opacity-100',
            )}
          >
            <input
              type="radio" name={name} value={option.value} checked={option.value === value}
              onChange={() => onChange(option.value)} className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A file picker that looks like a small button. */
export function ImagePicker({ label, onPick }: { label: string; onPick: (file: File) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center rounded-lg border border-[rgb(var(--border-default))] px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/5 has-focus-visible:outline-2 has-focus-visible:outline-[rgb(var(--status-success))]">
      {label}
      <input
        type="file" accept="image/png,image/jpeg,image/webp" className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so the same file can be picked again
          if (file) onPick(file)
        }}
      />
    </label>
  )
}
