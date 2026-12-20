import type { FontStyle } from './fonts'

/** SVG has no line breaking, so text is measured and broken here. */
let context: CanvasRenderingContext2D | null | undefined

function measure(text: string, font: FontStyle, size: number): number {
  if (context === undefined) {
    context = typeof document === 'undefined' ? null : (document.createElement('canvas').getContext('2d') ?? null)
  }
  // Without a canvas (server, tests) an average width is close enough.
  if (!context) return text.length * size * font.scale * 0.5
  context.font = `${font.weight} ${size * font.scale}px ${font.family}`
  return context.measureText(text).width
}

export function wrap(text: string, font: FontStyle, size: number, width: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word
      if (line && measure(longer, font, size) > width) {
        lines.push(line)
        line = word
      } else {
        line = longer
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

/**
 * Break into as few lines as the width allows, then narrow them evenly, so no
 * word is left alone on the last line.
 */
export function wrapEvenly(text: string, font: FontStyle, size: number, width: number): string[] {
  const widest = wrap(text, font, size, width)
  if (widest.length < 2 || text.includes('\n')) return widest
  let low = width / 2
  let high = width
  for (let i = 0; i < 8; i++) {
    const middle = (low + high) / 2
    if (wrap(text, font, size, middle).length > widest.length) low = middle
    else high = middle
  }
  return wrap(text, font, size, high)
}

/** The largest size, up to `size`, at which the text holds on one line. */
export function fit(text: string, font: FontStyle, size: number, width: number, smallest = size * 0.5): number {
  const natural = measure(text, font, size)
  return natural <= width ? size : Math.max(smallest, (size * width) / natural)
}

export interface TextBlock {
  field?: string
  text: string
  font: FontStyle
  size: number
  fill: string
  /** Space above, in the same unit as the size. */
  gap: number
  leading?: number
  /** Narrower than the column, to stay clear of something beside it. */
  width?: number
  /** Shrink to stay on one line before it may break. */
  oneLine?: boolean
  rtl?: boolean
  opacity?: number
}

export interface PlacedLine {
  text: string
  y: number
}

export interface PlacedBlock extends Omit<TextBlock, 'gap'> {
  lines: PlacedLine[]
  top: number
  bottom: number
}

function place(blocks: TextBlock[], width: number, scale: number): { placed: PlacedBlock[]; height: number } {
  let y = 0
  const placed: PlacedBlock[] = []
  for (const block of blocks) {
    if (!block.text.trim()) continue
    const leading = block.leading ?? 1.3
    const wanted = block.size * scale
    const room = block.width ?? width
    const size = block.oneLine ? fit(block.text, block.font, wanted, room, wanted * 0.55) : wanted
    const lines = wrapEvenly(block.text, block.font, size, room)
    if (placed.length) y += block.gap * scale
    const top = y
    const step = size * block.font.scale * leading
    placed.push({
      ...block,
      size,
      top,
      // The baseline sits about a third of the letter height under the middle of the line.
      lines: lines.map((text, i) => ({ text, y: top + step * (i + 0.5) + size * block.font.scale * 0.33 })),
      bottom: top + step * lines.length,
    })
    y = top + step * lines.length
  }
  return { placed, height: y }
}

/**
 * Stack blocks of text between two heights. Long wording shrinks as a whole, so
 * a certificate never runs into its signatures.
 */
export function stack(
  blocks: TextBlock[],
  area: { width: number; top: number; bottom: number; align?: 'top' | 'middle' },
): PlacedBlock[] {
  const room = area.bottom - area.top
  let scale = 1
  let result = place(blocks, area.width, scale)
  while (result.height > room && scale > 0.5) {
    scale -= 0.04
    result = place(blocks, area.width, scale)
  }
  const offset = area.top + (area.align === 'top' ? 0 : Math.max(0, (room - result.height) / 2))
  return result.placed.map((block) => ({
    ...block,
    top: block.top + offset,
    bottom: block.bottom + offset,
    lines: block.lines.map((line) => ({ ...line, y: line.y + offset })),
  }))
}
