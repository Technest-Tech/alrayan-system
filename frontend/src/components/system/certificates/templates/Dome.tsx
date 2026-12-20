import { mix } from '@/lib/system/certificates/color'
import type { MotifKey } from '@/lib/system/certificates/design'
import { vault, vaultStars } from '@/lib/system/certificates/geometry'
import { stack } from '@/lib/system/certificates/layout'
import {
  BASMALA, Blocks, Foil, InkFilter, Line, Logo, ORNAMENT_LEVEL, PAGE_HEIGHT, PAGE_WIDTH, Seal, Signature,
  dateText, fontsOf, numberText, type TemplateProps,
} from './parts'

const CENTER = PAGE_WIDTH / 2
const MIDDLE = PAGE_HEIGHT / 2
const WIDTH = 560
/** The oculus: the open circle that holds the text. */
const OCULUS = 372
/** Just past the page corners, so the vault runs off every edge. */
const OUTER = 740

const COFFERS: Record<MotifKey, { n: number; stretch: number; points: number }> = {
  star: { n: 32, stretch: 1.5, points: 8 },
  rosette: { n: 40, stretch: 1.7, points: 12 },
  lattice: { n: 24, stretch: 1.35, points: 4 },
}

/** The inside of a dome seen from below, the text in the light at its centre. */
export function Dome({ design, issuedOn, number, uid }: TemplateProps) {
  const { theme, content } = design
  const { primary, accent, paper } = theme.colors
  const fonts = fontsOf(theme)
  const level = ORNAMENT_LEVEL[theme.ornament]
  const deep = mix(primary, '#000000', 0.42)
  const light = mix(primary, '#FFFFFF', 0.06)
  const soft = mix(paper, primary, 0.2)

  const { n, stretch, points } = COFFERS[theme.motif]
  const cells = (inset: number) => vault(CENTER, MIDDLE, OCULUS, OUTER, n, stretch, inset)
  const stars = (size: number) => vaultStars(CENTER, MIDDLE, OCULUS, OUTER, n, stretch, points, size)

  const logo = theme.show.logo
  const basmala = theme.show.basmala
  const top = 78 + (logo ? 94 : 0) + (basmala ? 30 : 0)
  const text = stack(
    [
      { field: 'heading', text: content.heading, font: fonts.heading, size: 37, fill: mix(accent, '#FFFFFF', 0.25), gap: 0, leading: 1.2, oneLine: true },
      ...(theme.show.arabicTitle
        ? [{ field: 'arabicTitle', text: content.arabicTitle, font: fonts.arabic, size: 23, fill: mix(accent, '#FFFFFF', 0.25), gap: 2, leading: 1.35, rtl: true }]
        : []),
      { field: 'intro', text: content.intro, font: fonts.text, size: 17.5, fill: soft, gap: 14 },
      { field: 'studentName', text: content.studentName, font: fonts.name, size: 56, fill: paper, gap: 4, leading: 1.18, oneLine: true },
      { field: 'lead', text: content.lead, font: fonts.text, size: 17.5, fill: soft, gap: 8 },
      { field: 'achievement', text: content.achievement, font: fonts.heading, size: 27, fill: paper, gap: 4, leading: 1.25 },
      { field: 'note', text: content.note, font: fonts.text, size: 15.5, fill: soft, gap: 12, leading: 1.5 },
    ],
    { width: WIDTH, top, bottom: 592, align: 'middle' },
  )

  return (
    <>
      <defs>
        <Foil id={`${uid}-foil`} color={accent} />
        <InkFilter id={`${uid}-ink`} color={paper} />
        <radialGradient id={`${uid}-vault`} gradientUnits="userSpaceOnUse" cx={CENTER} cy={MIDDLE} r={OUTER}>
          <stop offset={OCULUS / OUTER} stopColor={primary} />
          <stop offset="1" stopColor={deep} />
        </radialGradient>
        <radialGradient id={`${uid}-light`} gradientUnits="userSpaceOnUse" cx={CENTER} cy={MIDDLE} r={OCULUS}>
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={primary} />
        </radialGradient>
        <clipPath id={`${uid}-page`}><rect width={PAGE_WIDTH} height={PAGE_HEIGHT} /></clipPath>
      </defs>

      <rect width={PAGE_WIDTH} height={PAGE_HEIGHT} fill={`url(#${uid}-vault)`} />

      <g clipPath={`url(#${uid}-page)`}>
        <path d={cells(0.82)} fill={deep} opacity={0.55} />
        <g fill="none" stroke={accent} strokeLinejoin="round" opacity={level}>
          <path d={cells(1)} strokeWidth={1.6} />
          {theme.motif === 'lattice'
            ? <path d={cells(0.56)} strokeWidth={1.1} opacity={0.75} />
            : <path d={stars(0.56)} strokeWidth={1.2} opacity={0.9} />}
        </g>
        {theme.motif !== 'lattice' && <path d={stars(0.24)} fill={accent} opacity={level * 0.9} />}
      </g>

      <circle cx={CENTER} cy={MIDDLE} r={OCULUS} fill={`url(#${uid}-light)`} stroke={`url(#${uid}-foil)`} strokeWidth={3.5} />
      <circle cx={CENTER} cy={MIDDLE} r={OCULUS - 11} fill="none" stroke={accent} strokeWidth={1} opacity={0.6} />

      <Logo theme={theme} background={primary} cx={CENTER} cy={120} width={130} height={86} />
      {basmala && (
        <Line x={CENTER} y={logo ? 194 : 104} anchor="middle" rtl font={fonts.arabic} size={20} fill={soft}>{BASMALA}</Line>
      )}

      <Blocks blocks={text} x={CENTER} anchor="middle" />

      <Signature who="teacher" design={design} x={CENTER - 124} y={650} width={186} anchor="middle" ink={paper} rule={mix(accent, primary, 0.35)} inkFilter={`${uid}-ink`} />
      <Signature who="director" design={design} x={CENTER + 124} y={650} width={186} anchor="middle" ink={paper} rule={mix(accent, primary, 0.35)} inkFilter={`${uid}-ink`} />
      <Seal theme={theme} cx={CENTER} cy={OCULUS + MIDDLE + 8} r={34} foil={`${uid}-foil`} />

      <Line x={CENTER} y={728} anchor="middle" font={fonts.text} size={13} fill={soft} field="issuedOn">{dateText(design, issuedOn)}</Line>
      <Line x={CENTER} y={749} anchor="middle" font={fonts.text} size={12} fill={soft} field="footer">
        {[numberText(design, number), content.footer].filter(Boolean).join('\u2003')}
      </Line>
    </>
  )
}
