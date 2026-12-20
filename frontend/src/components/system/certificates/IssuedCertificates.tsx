'use client'
import { useDeferredValue, useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { useCertificates } from '@/hooks/system/useCertificates'
import { formatDay } from '@/lib/system/certificates/design'
import { useI18n } from '@/lib/system/i18n'
import { cn } from '@/lib/utils'
import { CERTIFICATE_TYPES, type Certificate } from '@/types/system/certificate'
import { CARD_STYLE, INPUT_CLASS } from './fields'

const COLUMNS = ['student', 'title', 'type', 'number', 'issued', 'status'] as const

export function CertificateStatus({ certificate }: { certificate: Certificate }) {
  const { t } = useI18n()
  return certificate.is_revoked
    ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">{t('certificates.status.revoked')}</span>
    : <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">{t('status.active')}</span>
}

export function IssuedCertificates() {
  const { t, locale } = useI18n()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const q = useDeferredValue(search.trim())
  const { data, isPending, error } = useCertificates({ q, type, page, per_page: 20 })

  const certificates = data?.data ?? []
  const pages = data?.meta.last_page ?? 1
  const filtered = !!q || !!type

  return (
    <section aria-labelledby="issued-certificates">
      <h2 id="issued-certificates" className="text-base font-semibold">{t('certificates.issued.heading')}</h2>

      <div className="mt-4 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-80">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="search" value={search} aria-label={t('certificates.issued.search')} placeholder={t('certificates.issued.search')}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }} className={cn(INPUT_CLASS, 'pl-9')}
          />
        </div>
        <select
          value={type} aria-label={t('certificates.table.type')} onChange={(e) => { setType(e.target.value); setPage(1) }}
          className={cn(INPUT_CLASS, 'w-auto')}
        >
          <option value="">{t('certificates.issued.allTypes')}</option>
          {CERTIFICATE_TYPES.map((key) => <option key={key} value={key}>{t(`certificates.types.${key}`)}</option>)}
        </select>
      </div>

      <div className="mt-3 overflow-x-auto rounded-2xl" style={CARD_STYLE}>
        {error ? (
          <p className="p-8 text-center text-sm text-red-600">{error.message}</p>
        ) : isPending ? (
          <p className="p-8 text-center text-sm opacity-60">{t('common.loading')}</p>
        ) : certificates.length === 0 ? (
          <p className="p-8 text-center text-sm opacity-60">{t(filtered ? 'certificates.issued.noMatch' : 'certificates.issued.empty')}</p>
        ) : (
          <table className="w-full min-w-[760px] text-sm">
            <thead style={{ background: 'rgb(var(--surface-card-2))' }}>
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column} className="px-4 py-3 text-left text-xs font-medium opacity-60">{t(`certificates.table.${column}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {certificates.map((certificate) => (
                <tr key={certificate.id} className="relative border-t border-[rgb(var(--border-default))] transition-colors hover:bg-black/[0.02]">
                  <td className="px-4 py-3 font-medium">
                    {/* The link covers the row, so anywhere on it opens the certificate. */}
                    <Link href={`/certificates/${certificate.id}`} className="after:absolute after:inset-0">
                      {certificate.student?.name ?? '—'}
                    </Link>
                  </td>
                  <td className="max-w-72 truncate px-4 py-3">{certificate.title}</td>
                  <td className="px-4 py-3 opacity-70">{t(`certificates.types.${certificate.type}`)}</td>
                  <td className="px-4 py-3 tabular-nums opacity-70">{certificate.certificate_number}</td>
                  <td className="whitespace-nowrap px-4 py-3 opacity-70">{formatDay(certificate.issued_on, locale)}</td>
                  <td className="px-4 py-3"><CertificateStatus certificate={certificate} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="cursor-pointer underline underline-offset-4 disabled:cursor-default disabled:opacity-30">
            {t('certificates.issued.previous')}
          </button>
          <span className="opacity-60">{t('certificates.issued.pageOf', { page: String(page), pages: String(pages) })}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="cursor-pointer underline underline-offset-4 disabled:cursor-default disabled:opacity-30">
            {t('certificates.issued.next')}
          </button>
        </div>
      )}
    </section>
  )
}
