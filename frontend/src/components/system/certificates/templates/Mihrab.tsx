import { isDark, mix } from '@/lib/system/certificates/color'
import { arch, starOutline, tiling } from '@/lib/system/certificates/geometry'
import { fit, stack } from '@/lib/system/certificates/layout'
import {
  BASMALA, Blocks, Foil, InkFilter, Line, Logo, ORNAMENT_LEVEL, PAGE_HEIGHT, PAGE_WIDTH, Seal, Signature,
  dateText, fontsOf, numberText, type TemplateProps,
} from './parts'

const PANEL = 404
const CENTER = PANEL / 2
const LEFT = 476
const RIGHT = 1118
const WIDTH = RIGHT - LEFT

/** A prayer niche filled with ornament on the left; the text reads down the right. */
export function Mihrab({ design, issuedOn, number, uid }: TemplateProps) {
  const { theme, content } = design
  const { primary, accent, paper, ink } = theme.colors
  const fonts = fontsOf(theme)
  const level = ORNAMENT_LEVEL[theme.ornament]
  const deep = mix(primary, '#000000', isDark(primary) ? 0.26 : 0.1)
  const muted = mix(ink, paper, 0.28)

  const headingWidth = theme.show.arabicTitle && content.arabicTitle ? WIDTH * 0.7 : WIDTH
  const text = stack(
    [
      { field: 'intro', text: content.intro, font: fonts.text, size: 20, fill: muted, gap: 0 },
      { field: 'studentName', text: content.studentName, font: fonts.name, size: 70, fill: primary, gap: 6, leading: 1.16, oneLine: true },
      { field: 'lead', text: content.lead, font: fonts.text, size: 20, fill: muted, gap: 14 },
      { field: 'achievement', text: content.achievement, font: fonts.heading, size: 31, fill: ink, gap: 8, leading: 1.22 },
      { field: 'note', text: content.note, font: fonts.text, size: 17.5, fill: muted, gap: 20, leading: 1.5 },
    ],
    { width: WIDTH, top: 196, bottom: 574, align: 'middle' },
  )

  return (
    <>
      <defs>
        <Foil id={`${uid}-foil`} color={accent} />
        <InkFilter id={`${uid}-ink`} color={ink} />
        <clipPath id={`${uid}-niche`}><path d={arch(CENTER, 266, 128, PAGE_HEIGHT)} /></clipPath>
      </defs>

      <rect width={PAGE_WIDTH} height={PAGE_HEIGHT} fill={paper} />
      <rect width={PANEL} height={PAGE_HEIGHT} fill={primary} />

      {/* The niche, one arch inside the other */}
      <path d={arch(CENTER, 330, 62, PAGE_HEIGHT + 4)} fill="none" stroke={accent} strokeWidth={1} opacity={0.45 * level} />
      <path d={arch(CENTER, 302, 92, PAGE_HEIGHT + 4)} fill={mix(primary, deep, 0.5)} stroke={`url(#${uid}-foil)`} strokeWidth={3} />
      <path d={arch(CENTER, 266, 128, PAGE_HEIGHT + 4)} fill={deep} />
      <g clipPath={`url(#${uid}-niche)`}>
        <path
          d={tiling(theme.motif, CENTER - 168, 128, 336, 712, theme.motif === 'rosette' ? 112 : 84)}
          fill="none" stroke={accent} strokeWidth={1.35} strokeLinejoin="round" opacity={level * 0.85}
        />
      </g>
      <path d={arch(CENTER, 266, 128, PAGE_HEIGHT + 4)} fill="none" stroke={accent} strokeWidth={1.2} />

      {theme.show.logo && (
        <g>
          <path d={starOutline(CENTER, 486, 120, 107, 16)} fill={deep} stroke={`url(#${uid}-foil)`} strokeWidth={2.4} />
          <circle cx={CENTER} cy={486} r={97} fill={deep} stroke={accent} strokeWidth={1} />
          <Logo theme={theme} background={deep} cx={CENTER} cy={486} width={142} height={128} />
        </g>
      )}

      {theme.show.basmala && (
        <Line x={RIGHT} y={66} anchor="end" rtl font={fonts.arabic} size={22} fill={muted}>{BASMALA}</Line>
      )}
      <Line
        x={LEFT} y={128} font={fonts.heading} size={fit(content.heading, fonts.heading, 42, headingWidth)}
        fill={ink} field="heading"
      >
        {content.heading}
      </Line>
      {theme.show.arabicTitle && (
        <Line x={RIGHT} y={128} anchor="end" rtl font={fonts.arabic} size={fit(content.arabicTitle, fonts.arabic, 34, WIDTH * 0.28)} fill={primary} field="arabicTitle">
          {content.arabicTitle}
        </Line>
      )}
      <line x1={LEFT} x2={RIGHT} y1={160} y2={160} stroke={accent} strokeWidth={2} />

      <Blocks blocks={text} x={LEFT} />

      <Signature who="teacher" design={design} x={LEFT} y={672} width={226} ink={ink} rule={mix(ink, paper, 0.55)} inkFilter={`${uid}-ink`} />
      <Signature who="director" design={design} x={LEFT + 262} y={672} width={226} ink={ink} rule={mix(ink, paper, 0.55)} inkFilter={`${uid}-ink`} />
      <Seal theme={theme} cx={RIGHT - 54} cy={672} r={56} foil={`${uid}-foil`} />

      <Line x={LEFT} y={784} font={fonts.text} size={15} fill={muted} field="issuedOn">{dateText(design, issuedOn)}</Line>
      <Line x={RIGHT} y={784} anchor="end" font={fonts.text} size={15} fill={muted} field="footer">
        {[numberText(design, number), content.footer].filter(Boolean).join('\u2003')}
      </Line>
    </>
  )
}
