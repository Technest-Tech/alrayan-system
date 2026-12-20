'use client'
import { useState, type ReactNode, type Ref } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/system/primitives/PageHeader'
import { useSaveCertificateTemplate, type SavedTemplates } from '@/hooks/system/useCertificates'
import { PLACEHOLDERS, SAMPLES } from '@/lib/system/certificates/design'
import {
  missingFrom, switchTemplate, templateOf, withPlaceholders,
  type CertificateDraft, type DraftProblem,
} from '@/lib/system/certificates/draft'
import { useI18n } from '@/lib/system/i18n'
import { cn } from '@/lib/utils'
import { CertificateArt } from './CertificateArt'
import { ContentPanel } from './ContentPanel'
import { CARD_STYLE } from './fields'
import { ThemePanel } from './ThemePanel'

type Tab = 'content' | 'theme'

interface Props {
  /** Issue a new certificate, correct an issued one, or set up a template. */
  mode: 'issue' | 'edit' | 'template'
  title: string
  description: string
  initial: CertificateDraft
  saved: SavedTemplates
  number: string | null
  /** The buttons of the page; `check` reports what is missing and says whether all is well. */
  actions: (designer: {
    draft: CertificateDraft
    check: (needsStudent: boolean) => boolean
  }) => ReactNode
  svgRef?: Ref<SVGSVGElement>
}

/** Panels on the left, the certificate on the right, always showing the current state. */
export function CertificateDesigner({ mode, title, description, initial, saved, number, actions, svgRef }: Props) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(initial)
  const [tab, setTab] = useState<Tab>(mode === 'template' ? 'theme' : 'content')
  const [problems, setProblems] = useState<DraftProblem[]>([])
  const saveTemplate = useSaveCertificateTemplate()

  const templateName = t(`certificates.templates.${draft.template}.name`)
  const { language } = draft.design
  const preview = withPlaceholders(draft.design, (mode === 'template' ? SAMPLES : PLACEHOLDERS)[language])

  function change(next: CertificateDraft) {
    setDraft(next)
    // A problem goes away as soon as it is fixed, and none appears while typing.
    if (problems.length) setProblems(problems.filter((p) => missingFrom(next, true).includes(p)))
  }

  function focusField(field: string) {
    setTab('content')
    // The panel may only be drawn once the tab has changed.
    requestAnimationFrame(() => document.getElementById(`cert-${field}`)?.focus())
  }

  function check(needsStudent: boolean): boolean {
    const missing = missingFrom(draft, needsStudent)
    setProblems(missing)
    if (missing.length) focusField(missing[0])
    return missing.length === 0
  }

  async function saveAsTemplate() {
    try {
      await saveTemplate.mutateAsync({ template: draft.template, design: templateOf(draft) })
      toast.success(t('certificates.designer.templateSaved', { template: templateName }))
    } catch (error) {
      toast.error(t('certificates.designer.failed', { reason: (error as Error).message }))
    }
  }

  return (
    <>
      <PageHeader title={title} description={description} actions={
        <div className="flex flex-wrap items-center gap-2">{actions({ draft, check })}</div>
      } />

      <div className="grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="order-2 overflow-hidden rounded-2xl xl:order-1" style={CARD_STYLE}>
          <div role="tablist" className="flex border-b border-[rgb(var(--border-default))]">
            {(['content', 'theme'] as const).map((key) => (
              <button
                key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                className={cn(
                  '-mb-px flex-1 cursor-pointer border-b-2 px-4 py-3 text-sm font-medium transition-colors outline-none focus-visible:bg-black/5',
                  tab === key ? 'border-[rgb(var(--status-success))]' : 'border-transparent opacity-60 hover:opacity-100',
                )}
              >
                {t(`certificates.designer.${key}`)}
              </button>
            ))}
          </div>

          {tab === 'content' ? (
            <ContentPanel mode={mode} draft={draft} onChange={change} problems={problems} />
          ) : (
            <ThemePanel
              template={draft.template} theme={draft.design.theme}
              onChange={(theme) => change({ ...draft, design: { ...draft.design, theme } })}
              onTemplateChange={mode === 'template' ? undefined : (to) => change(switchTemplate(draft, to, saved))}
              footer={mode === 'issue' && (
                <div>
                  <button
                    type="button" onClick={saveAsTemplate} disabled={saveTemplate.isPending}
                    className="cursor-pointer text-sm font-medium text-[rgb(var(--status-success))] underline underline-offset-4 disabled:opacity-50"
                  >
                    {t('certificates.designer.saveAsDefault', { template: templateName })}
                  </button>
                  <p className="mt-1 text-xs opacity-60">{t('certificates.designer.saveAsDefaultHint')}</p>
                </div>
              )}
            />
          )}
        </div>

        <div className="order-1 xl:sticky xl:top-20 xl:order-2">
          {/* Clicking is a shortcut to the field; the form itself serves the keyboard. */}
          <div
            className="overflow-hidden rounded-lg shadow-[0_2px_24px_rgb(11_31_58/0.14)] [&_[data-field]]:cursor-pointer [&_[data-field]:hover]:opacity-65"
            onClick={(e) => {
              const field = (e.target as Element).closest('[data-field]')?.getAttribute('data-field')
              if (field) focusField(field)
            }}
          >
            <CertificateArt
              ref={svgRef} template={draft.template} design={preview} issuedOn={draft.issuedOn} number={number}
              label={t('certificates.designer.preview')}
            />
          </div>
          <p className="mt-3 text-xs opacity-60">
            {t('certificates.designer.clickToEdit')}{' '}
            {mode === 'issue' && t('certificates.designer.numberLater')}
            {mode === 'template' && t('certificates.designer.sampleDetails')}
          </p>
        </div>
      </div>
    </>
  )
}
