'use client'
import { useState, type ReactNode } from 'react'
import { PALETTES } from '@/lib/system/certificates/brand'
import { isHexColor } from '@/lib/system/certificates/color'
import {
  FONT_KEYS, MOTIF_KEYS, ORNAMENT_KEYS, TEMPLATE_COLOR_ROLES, TEMPLATE_KEYS,
  type CertificateColors, type CertificateTheme, type CertificateVisibility, type FontKey, type MotifKey, type TemplateKey,
} from '@/lib/system/certificates/design'
import { isReadable } from '@/lib/system/certificates/draft'
import { FONT_SETS, useCertificateFonts } from '@/lib/system/certificates/fonts'
import { tiling } from '@/lib/system/certificates/geometry'
import { readLogo } from '@/lib/system/certificates/images'
import { useI18n } from '@/lib/system/i18n'
import { cn } from '@/lib/utils'
import { Choices, ImagePicker, INPUT_CLASS, Labelled, Section } from './fields'

const PICKED = 'border-[rgb(var(--status-success))] ring-1 ring-[rgb(var(--status-success))]'
const NOT_PICKED = 'border-[rgb(var(--border-default))] hover:border-[rgb(var(--border-strong))]'
const FOCUS = 'cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--status-success))]'

const SHOWN: (keyof CertificateVisibility)[] = ['logo', 'basmala', 'arabicTitle', 'seal', 'hijriDate', 'number']

interface Props {
  template: TemplateKey
  /** Left out where the template is fixed. */
  onTemplateChange?: (template: TemplateKey) => void
  theme: CertificateTheme
  onChange: (theme: CertificateTheme) => void
  footer?: ReactNode
}

export function ThemePanel({ template, onTemplateChange, theme, onChange, footer }: Props) {
  const { t } = useI18n()
  const [logoFailed, setLogoFailed] = useState(false)
  const set = (changes: Partial<CertificateTheme>) => onChange({ ...theme, ...changes })
  const roles = TEMPLATE_COLOR_ROLES[template]
  const sameColors = (colors: CertificateColors) => roles.every((role) => colors[role].toLowerCase() === theme.colors[role].toLowerCase())

  async function pickLogo(file: File) {
    try {
      set({ logo: await readLogo(file), show: { ...theme.show, logo: true } })
      setLogoFailed(false)
    } catch {
      setLogoFailed(true)
    }
  }

  return (
    <>
      {onTemplateChange && (
        <Section>
          <Choices<TemplateKey>
            label={t('certificates.designer.template')} value={template} onChange={onTemplateChange}
            options={TEMPLATE_KEYS.map((key) => ({ value: key, label: t(`certificates.templates.${key}.name`) }))}
          />
        </Section>
      )}

      <Section title={t('certificates.theme.colors')}>
        <div className="grid grid-cols-3 gap-2">
          {PALETTES.map(({ key, colors }) => (
            <button
              key={key} type="button" aria-pressed={sameColors(colors)} onClick={() => set({ colors })}
              className={cn('overflow-hidden rounded-xl border text-left transition-colors', FOCUS, sameColors(colors) ? PICKED : NOT_PICKED)}
            >
              <span className="flex h-8">
                <span className="flex-[3]" style={{ background: colors.primary }} />
                <span className="flex-1" style={{ background: colors.accent }} />
                <span className="flex-1" style={{ background: colors.paper }} />
              </span>
              <span className="block truncate px-2 py-1.5 text-xs">{t(`certificates.theme.palettes.${key}`)}</span>
            </button>
          ))}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium opacity-70">{t('certificates.theme.customColors')}</legend>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {roles.map((role) => (
              <ColorField
                key={role} label={t(`certificates.theme.${template === 'dome' ? 'domeRoles' : 'roles'}.${role}`)}
                value={theme.colors[role]} onChange={(value) => set({ colors: { ...theme.colors, [role]: value } })}
              />
            ))}
          </div>
        </fieldset>

        {!isReadable(template, theme) && (
          <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('certificates.theme.hardToRead')}</p>
        )}
      </Section>

      <Section title={t('certificates.theme.font')}>
        <div className="grid grid-cols-2 gap-2">
          {FONT_KEYS.map((key) => (
            <FontOption key={key} font={key} label={t(`certificates.theme.fonts.${key}`)} picked={key === theme.font} onPick={() => set({ font: key })} />
          ))}
        </div>
      </Section>

      <Section title={t('certificates.theme.motif')}>
        <div className="grid grid-cols-3 gap-2">
          {MOTIF_KEYS.map((key) => (
            <MotifOption key={key} motif={key} colors={theme.colors} label={t(`certificates.theme.motifs.${key}`)} picked={key === theme.motif} onPick={() => set({ motif: key })} />
          ))}
        </div>
        <Choices
          label={t('certificates.theme.ornament')} value={theme.ornament} onChange={(ornament) => set({ ornament })}
          options={ORNAMENT_KEYS.map((key) => ({ value: key, label: t(`certificates.theme.ornaments.${key}`) }))}
        />
      </Section>

      <Section title={t('certificates.theme.logo')}>
        <div className="flex flex-wrap items-center gap-2">
          <ImagePicker label={t('certificates.theme.logoChange')} onPick={pickLogo} />
          {theme.logo && (
            <button type="button" onClick={() => set({ logo: null })} className="cursor-pointer px-1 text-xs underline underline-offset-2 opacity-70 hover:opacity-100">
              {t('certificates.theme.logoReset')}
            </button>
          )}
        </div>
        {logoFailed && <p className="text-xs text-red-600" role="alert">{t('certificates.problems.logo')}</p>}
      </Section>

      <Section title={t('certificates.theme.show')}>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {SHOWN.map((key) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox" checked={theme.show[key]} className="size-4 accent-[rgb(var(--status-success))]"
                onChange={(e) => set({ show: { ...theme.show, [key]: e.target.checked } })}
              />
              {t(`certificates.theme.shown.${key}`)}
            </label>
          ))}
        </div>
      </Section>

      {footer && <Section>{footer}</Section>}
    </>
  )
}

/** A swatch to pick from and a code to paste; a half-typed code changes nothing. */
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [typing, setTyping] = useState<string | null>(null)
  return (
    <Labelled label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color" value={value} aria-label={label} onChange={(e) => { setTyping(null); onChange(e.target.value.toUpperCase()) }}
          className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-[rgb(var(--border-default))] bg-white p-1"
        />
        <input
          type="text" value={typing ?? value} maxLength={7} spellCheck={false} aria-label={label} className={cn(INPUT_CLASS, 'tabular-nums')}
          onChange={(e) => {
            const text = e.target.value.trim()
            const code = text.startsWith('#') ? text : `#${text}`
            setTyping(e.target.value)
            if (isHexColor(code)) onChange(code.toUpperCase())
          }}
          onBlur={() => setTyping(null)}
        />
      </div>
    </Labelled>
  )
}

function FontOption({ font, label, picked, onPick }: { font: FontKey; label: string; picked: boolean; onPick: () => void }) {
  const ready = useCertificateFonts(font)
  const { name } = FONT_SETS[font]
  return (
    <button type="button" aria-pressed={picked} onClick={onPick} className={cn('rounded-xl border bg-white px-3 py-2 text-left transition-colors', FOCUS, picked ? PICKED : NOT_PICKED)}>
      <span
        aria-hidden className="block h-8 truncate leading-8 transition-opacity"
        style={{ fontFamily: name.family, fontWeight: name.weight, fontSize: 21 * name.scale, opacity: ready ? 1 : 0 }}
      >
        Maryam
      </span>
      <span className="block text-xs opacity-70">{label}</span>
    </button>
  )
}

function MotifOption({ motif, colors, label, picked, onPick }: {
  motif: MotifKey; colors: CertificateColors; label: string; picked: boolean; onPick: () => void
}) {
  return (
    <button type="button" aria-pressed={picked} onClick={onPick} className={cn('overflow-hidden rounded-xl border text-left transition-colors', FOCUS, picked ? PICKED : NOT_PICKED)}>
      <svg viewBox="0 0 120 56" className="block w-full" aria-hidden style={{ background: colors.primary }}>
        <path d={tiling(motif, 0, 0, 120, 56, motif === 'lattice' ? 44 : 40)} fill="none" stroke={colors.accent} strokeWidth={1} />
      </svg>
      <span className="block px-2 py-1.5 text-xs">{label}</span>
    </button>
  )
}
