import { certificateBrand } from '@/lib/system/certificates/brand'
import { isDark, mix } from '@/lib/system/certificates/color'
import {
  formatDay, formatHijriDay,
  type CertificateDesign, type CertificateTheme, type OrnamentKey,
} from '@/lib/system/certificates/design'
import { FONT_SETS, type FontSet, type FontStyle } from '@/lib/system/certificates/fonts'
import { starOutline } from '@/lib/system/certificates/geometry'
import { fit, type PlacedBlock } from '@/lib/system/certificates/layout'

/** A4 landscape at four units to the millimetre. */
export const PAGE_WIDTH = 1188
export const PAGE_HEIGHT = 840

export const BASMALA = 'بسم الله الرحمن الرحيم'

export interface TemplateProps {
  design: CertificateDesign
  /** yyyy-mm-dd */
  issuedOn: string
  number: string | null
  /** Makes gradient and clip names unique when several certificates share a page. */
  uid: string
}

export const fontsOf = (theme: CertificateTheme): FontSet => FONT_SETS[theme.font]

export const ORNAMENT_LEVEL: Record<OrnamentKey, number> = { soft: 0.5, medium: 0.78, strong: 1 }

type Anchor = 'start' | 'middle' | 'end'

interface LineProps {
  x: number
  y: number
  font: FontStyle
  size: number
  fill: string
  anchor?: Anchor
  field?: string
  rtl?: boolean
  opacity?: number
  children: string
}

export function Line({ x, y, font, size, fill, anchor = 'start', field, rtl, opacity, children }: LineProps) {
  if (!children.trim()) return null
  // In a right-to-left run "start" is the right-hand side.
  const textAnchor = rtl && anchor !== 'middle' ? (anchor === 'start' ? 'end' : 'start') : anchor
  return (
    <text
      x={x} y={y} fill={fill} opacity={opacity} textAnchor={textAnchor}
      direction={rtl ? 'rtl' : undefined} data-field={field}
      style={{ fontFamily: font.family, fontWeight: font.weight, fontSize: size * font.scale }}
    >
      {children}
    </text>
  )
}

export function Blocks({ blocks, x, anchor = 'start' }: { blocks: PlacedBlock[]; x: number; anchor?: Anchor }) {
  return blocks.map((block, i) => (
    <g key={i} data-field={block.field}>
      {block.lines.map((line, j) => (
        <Line
          key={j} x={x} y={line.y} font={block.font} size={block.size} fill={block.fill}
          anchor={anchor} rtl={block.rtl} opacity={block.opacity}
        >
          {line.text}
        </Line>
      ))}
    </g>
  ))
}

/** The accent colour lit like metal leaf, used sparingly on frames and the seal. */
export function Foil({ id, color }: { id: string; color: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor={mix(color, '#FFFFFF', 0.28)} />
      <stop offset="0.35" stopColor={color} />
      <stop offset="0.6" stopColor={mix(color, '#000000', 0.14)} />
      <stop offset="0.8" stopColor={mix(color, '#FFFFFF', 0.18)} />
      <stop offset="1" stopColor={color} />
    </linearGradient>
  )
}

export function Logo({ theme, background, cx, cy, width, height }: {
  theme: CertificateTheme; background: string; cx: number; cy: number; width: number; height: number
}) {
  if (!theme.show.logo) return null
  const { onDark, onLight } = certificateBrand.logo
  return (
    <image
      href={theme.logo ?? (isDark(background) ? onDark : onLight)}
      x={cx - width / 2} y={cy - height / 2} width={width} height={height}
      preserveAspectRatio="xMidYMid meet"
    />
  )
}

/** A signature is stored as transparent ink, so any template can recolour it. */
export function InkFilter({ id, color }: { id: string; color: string }) {
  return (
    <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
      <feFlood floodColor={color} />
      <feComposite in2="SourceAlpha" operator="in" />
    </filter>
  )
}

export function Signature({ who, design, x, y, width, height = 74, anchor = 'start', ink, rule, inkFilter }: {
  who: 'teacher' | 'director'
  design: CertificateDesign
  x: number
  /** Height of the line that is signed on. */
  y: number
  width: number
  /** Room for the signature itself, above the line. */
  height?: number
  anchor?: 'start' | 'middle'
  ink: string
  rule: string
  inkFilter: string
}) {
  const fonts = fontsOf(design.theme)
  const { content } = design
  const name = content[`${who}Name`]
  const role = content[`${who}Role`]
  const image = content[`${who}Signature`]
  const left = anchor === 'middle' ? x - width / 2 : x
  return (
    <g>
      {image && (
        <image
          href={image} x={left} y={y - height - 4} width={width} height={height} filter={`url(#${inkFilter})`}
          preserveAspectRatio={anchor === 'middle' ? 'xMidYMax meet' : 'xMinYMax meet'}
        />
      )}
      <line x1={left} x2={left + width} y1={y} y2={y} stroke={rule} strokeWidth={1.2} />
      <Line x={x} y={y + 25} anchor={anchor} font={fonts.strong} size={fit(name, fonts.strong, 17, width)} fill={ink} field={`${who}Name`}>{name}</Line>
      <Line
        x={x} y={name ? y + 46 : y + 25} anchor={anchor} font={fonts.text}
        size={fit(role, fonts.text, 15, width)} fill={ink} opacity={0.72} field={`${who}Role`}
      >
        {role}
      </Line>
    </g>
  )
}

export function Seal({ theme, cx, cy, r, foil }: { theme: CertificateTheme; cx: number; cy: number; r: number; foil: string }) {
  if (!theme.show.seal) return null
  const { arabic } = fontsOf(theme)
  return (
    <g>
      <path d={starOutline(cx, cy, r, r * 0.9, 24)} fill={`url(#${foil})`} />
      <circle cx={cx} cy={cy} r={r * 0.8} fill={theme.colors.primary} />
      <circle cx={cx} cy={cy} r={r * 0.74} fill="none" stroke={theme.colors.accent} strokeWidth={1} />
      <path d={starOutline(cx, cy, r * 0.7, r * 0.54, 8)} fill="none" stroke={theme.colors.accent} strokeWidth={1.2} />
      <Line
        x={cx} y={cy + r * 0.1} anchor="middle" rtl font={arabic}
        size={fit(certificateBrand.sealText, arabic, r * 0.42, r * 0.9)} fill={mix(theme.colors.accent, '#FFFFFF', 0.35)}
      >
        {certificateBrand.sealText}
      </Line>
    </g>
  )
}

/** "Issued on 20 December 2026", with the Hijri date when it is asked for. */
export function dateText(design: CertificateDesign, issuedOn: string): string {
  const day = formatDay(issuedOn, design.language)
  if (!day) return ''
  const hijri = design.theme.show.hijriDate ? formatHijriDay(issuedOn, design.language) : ''
  const prefix = design.language === 'fr' ? 'Délivré le' : 'Issued on'
  return `${prefix} ${day}${hijri ? ` (${hijri})` : ''}`
}

export function numberText(design: CertificateDesign, number: string | null): string {
  if (!number || !design.theme.show.number) return ''
  return design.language === 'fr' ? `N° ${number}` : `No. ${number}`
}
