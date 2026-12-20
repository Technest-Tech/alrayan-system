import { mix } from '@/lib/system/certificates/color'
import { starOutline, tiling } from '@/lib/system/certificates/geometry'
import { stack } from '@/lib/system/certificates/layout'
import {
  BASMALA, Blocks, Foil, InkFilter, Line, Logo, ORNAMENT_LEVEL, PAGE_HEIGHT, PAGE_WIDTH, Seal, Signature,
  dateText, fontsOf, numberText, type TemplateProps,
} from './parts'

/**
 * The border is one ring of a square grid. The page is 348 units wider than it
 * is tall, and 43.5 divides that exactly, so whole stars meet in every corner.
 */
const TILE = 43.5
const MARGIN = 28.5
const CENTER = PAGE_WIDTH / 2
const WIDTH = 760

const ring = (inset: number, thickness: number) => {
  const rect = (d: number) => `M${d},${d}H${PAGE_WIDTH - d}V${PAGE_HEIGHT - d}H${d}Z`
  return rect(inset) + rect(inset + thickness)
}

/** A manuscript page: strapwork border, centred text, name in script, seal. */
export function Illumination({ design, issuedOn, number, uid }: TemplateProps) {
  const { theme, content } = design
  const { primary, accent, paper, ink } = theme.colors
  const fonts = fontsOf(theme)
  const level = ORNAMENT_LEVEL[theme.ornament]
  const muted = mix(ink, paper, 0.25)
  const strap = tiling(
    theme.motif, MARGIN + TILE / 2, MARGIN + TILE / 2, PAGE_WIDTH - MARGIN * 2 - TILE, PAGE_HEIGHT - MARGIN * 2 - TILE, TILE,
  )

  const basmala = theme.show.basmala
  const logo = theme.show.logo
  const top = 114 + (basmala ? 36 : 0) + (logo ? 98 : 0)

  const text = stack(
    [
      { field: 'heading', text: content.heading, font: fonts.heading, size: 47, fill: primary, gap: 0, leading: 1.1, oneLine: true },
      ...(theme.show.arabicTitle
        ? [{ field: 'arabicTitle', text: content.arabicTitle, font: fonts.arabic, size: 25, fill: primary, gap: 0, leading: 1.4, rtl: true }]
        : []),
      { field: 'intro', text: content.intro, font: fonts.text, size: 18.5, fill: muted, gap: 14 },
      { field: 'studentName', text: content.studentName, font: fonts.name, size: 62, fill: ink, gap: 0, leading: 1.14, oneLine: true },
      { field: 'lead', text: content.lead, font: fonts.text, size: 18.5, fill: muted, gap: 24 },
      { field: 'achievement', text: content.achievement, font: fonts.heading, size: 29, fill: primary, gap: 4, leading: 1.2 },
      { field: 'note', text: content.note, font: fonts.text, size: 16.5, fill: muted, gap: 12, leading: 1.45, width: 560 },
    ],
    { width: WIDTH, top, bottom: 604, align: 'middle' },
  )
  const name = text.find((block) => block.field === 'studentName')

  return (
    <>
      <defs>
        <Foil id={`${uid}-foil`} color={accent} />
        <InkFilter id={`${uid}-ink`} color={ink} />
        <clipPath id={`${uid}-ring`}><path d={ring(MARGIN, TILE)} clipRule="evenodd" /></clipPath>
      </defs>

      <rect width={PAGE_WIDTH} height={PAGE_HEIGHT} fill={paper} />

      {/* Strapwork: a wide accent line with a narrower one of the ground on top */}
      <path d={ring(MARGIN, TILE)} fillRule="evenodd" fill={primary} />
      <g clipPath={`url(#${uid}-ring)`} fill="none" strokeLinejoin="round" opacity={level}>
        <path d={strap} stroke={accent} strokeWidth={4.2} />
        <path d={strap} stroke={primary} strokeWidth={1.8} />
      </g>
      <path d={ring(MARGIN - 6, 2.4)} fillRule="evenodd" fill={`url(#${uid}-foil)`} />
      <path d={ring(MARGIN + TILE, 2.4)} fillRule="evenodd" fill={`url(#${uid}-foil)`} />
      <path d={ring(MARGIN + TILE + 11, 1)} fillRule="evenodd" fill={accent} />

      {basmala && (
        <Line x={CENTER} y={124} anchor="middle" rtl font={fonts.arabic} size={23} fill={primary}>{BASMALA}</Line>
      )}
      <Logo theme={theme} background={paper} cx={CENTER} cy={(basmala ? 146 : 110) + 45} width={150} height={90} />

      <Blocks blocks={text} x={CENTER} anchor="middle" />
      {name && (
        <g stroke={accent} fill={accent}>
          <line x1={CENTER - 210} x2={CENTER - 14} y1={name.bottom + 8} y2={name.bottom + 8} strokeWidth={1.2} />
          <line x1={CENTER + 14} x2={CENTER + 210} y1={name.bottom + 8} y2={name.bottom + 8} strokeWidth={1.2} />
          <path d={starOutline(CENTER, name.bottom + 8, 7, 4.6, 8)} stroke="none" />
        </g>
      )}

      <Signature who="teacher" design={design} x={262} y={664} width={236} height={60} anchor="middle" ink={ink} rule={mix(ink, paper, 0.5)} inkFilter={`${uid}-ink`} />
      <Seal theme={theme} cx={CENTER} cy={668} r={50} foil={`${uid}-foil`} />
      <Signature who="director" design={design} x={PAGE_WIDTH - 262} y={664} width={236} height={60} anchor="middle" ink={ink} rule={mix(ink, paper, 0.5)} inkFilter={`${uid}-ink`} />

      <Line x={118} y={744} font={fonts.text} size={14.5} fill={muted} field="issuedOn">{dateText(design, issuedOn)}</Line>
      <Line x={CENTER} y={744} anchor="middle" font={fonts.text} size={14.5} fill={muted} field="footer">{content.footer}</Line>
      <Line x={PAGE_WIDTH - 118} y={744} anchor="end" font={fonts.text} size={14.5} fill={muted}>{numberText(design, number)}</Line>
    </>
  )
}
