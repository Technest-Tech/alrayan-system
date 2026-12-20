/**
 * The ornaments, computed rather than drawn: each one is a tiling of regular
 * polygons turned into stars by the traditional method (from the middle of every
 * side, two lines leave at a fixed angle and stop where they meet their
 * neighbours). Every result is a path string, cached because the preview redraws
 * on each keystroke while the ornament rarely changes.
 */
type Point = [number, number]

const cache = new Map<string, string>()

function cached(key: string, build: () => string): string {
  let path = cache.get(key)
  if (path === undefined) {
    path = build()
    cache.set(key, path)
  }
  return path
}

const rad = (degrees: number) => (degrees * Math.PI) / 180
const polar = (cx: number, cy: number, r: number, degrees: number): Point =>
  [cx + r * Math.cos(rad(degrees)), cy + r * Math.sin(rad(degrees))]

function toPath(points: Point[], close = true): string {
  return 'M' + points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') + (close ? 'Z' : '')
}

/** A star inside a regular polygon, its tips on the middle of each side. */
function starInPolygon(cx: number, cy: number, sides: number, side: number, vertexAngle: number, contact: number): string {
  const half = 180 / sides
  const apothem = side / (2 * Math.tan(rad(half)))
  // Distance from the centre to where two neighbouring lines meet, on the axis
  // through the vertex between them.
  const inner = (apothem * Math.cos(rad(contact))) / Math.cos(rad(contact - half))
  const points: Point[] = []
  for (let i = 0; i < sides; i++) {
    const angle = vertexAngle + (360 / sides) * i
    points.push(polar(cx, cy, inner, angle), polar(cx, cy, apothem, angle + half))
  }
  return toPath(points)
}

export type TilingKey = 'star' | 'rosette' | 'lattice'

/** A field of ornament covering a rectangle. `size` is the distance between two stars. */
export function tiling(kind: TilingKey, x: number, y: number, width: number, height: number, size: number): string {
  return cached(`t:${kind}:${x}:${y}:${width}:${height}:${size}`, () => {
    let d = ''

    if (kind === 'rosette') {
      // Dodecagons and triangles: twelve-pointed stars.
      const side = size / (2 + Math.sqrt(3))
      const row = (size * Math.sqrt(3)) / 2
      for (let j = -1; j * row <= height + size; j++) {
        for (let i = -1; i * size <= width + size; i++) {
          const cx = x + i * size + (j % 2 ? size / 2 : 0)
          const cy = y + j * row
          d += starInPolygon(cx, cy, 12, side, 15, 70)
          if (size >= 60) d += starInPolygon(cx, cy, 12, side * 0.46, 0, 60)
          const reach = size / Math.sqrt(3)
          const [ux, uy] = polar(cx, cy, reach, 30)
          const [vx, vy] = polar(cx, cy, reach, 90)
          d += starInPolygon(ux, uy, 3, side, 30, 70)
          d += starInPolygon(vx, vy, 3, side, 90, 70)
        }
      }
      return d
    }

    const step = kind === 'star' ? size : size / 2
    for (let j = 0; j * step <= height + step; j++) {
      for (let i = 0; i * step <= width + step; i++) {
        const cx = x + i * step
        const cy = y + j * step
        if (kind === 'star') {
          // Octagons and squares: the eight-pointed khatam.
          const side = size / (1 + Math.SQRT2)
          d += starInPolygon(cx, cy, 8, side, 22.5, 67.5)
          if (size >= 60) d += starInPolygon(cx, cy, 8, side * 0.42, 0, 45)
          d += starInPolygon(cx + size / 2, cy + size / 2, 4, side, 0, 67.5)
        } else {
          d += starInPolygon(cx, cy, 4, step, 45, 62)
        }
      }
    }
    return d
  })
}

/** The outline of a star with `n` points. */
export function starOutline(cx: number, cy: number, outer: number, inner: number, n: number, turn = -90): string {
  return cached(`o:${cx}:${cy}:${outer}:${inner}:${n}:${turn}`, () => {
    const points: Point[] = []
    for (let i = 0; i < n * 2; i++) points.push(polar(cx, cy, i % 2 ? inner : outer, turn + (180 / n) * i))
    return toPath(points)
  })
}

/**
 * The coffers of a dome seen from below: rings of diamonds that keep their
 * proportions as they grow towards the edge. `inset` draws the same cell smaller,
 * inside itself.
 */
export function vault(cx: number, cy: number, inner: number, outer: number, n: number, stretch: number, inset = 1): string {
  return cached(`v:${cx}:${cy}:${inner}:${outer}:${n}:${stretch}:${inset}`, () => {
    let d = ''
    const step = 360 / n
    const growth = Math.exp((rad(step) * stretch) / 2)
    for (let ring = 0, r = inner; r / growth < outer; ring++, r *= growth) {
      // r is the widest part of this ring's diamonds.
      const low = r * Math.pow(growth, -inset)
      const high = r * Math.pow(growth, inset)
      for (let i = 0; i < n; i++) {
        const a = step * (i + (ring % 2) / 2)
        const half = (step / 2) * inset
        d += toPath([polar(cx, cy, low, a), polar(cx, cy, r, a + half), polar(cx, cy, high, a), polar(cx, cy, r, a - half)])
      }
    }
    return d
  })
}

/** A small star in the middle of every coffer of `vault`. */
export function vaultStars(cx: number, cy: number, inner: number, outer: number, n: number, stretch: number, points: number, size: number): string {
  return cached(`w:${cx}:${cy}:${inner}:${outer}:${n}:${stretch}:${points}:${size}`, () => {
    let d = ''
    const step = 360 / n
    const growth = Math.exp((rad(step) * stretch) / 2)
    for (let ring = 0, r = inner; r / growth < outer; ring++, r *= growth) {
      for (let i = 0; i < n; i++) {
        const a = step * (i + (ring % 2) / 2)
        const [x, y] = polar(cx, cy, r, a)
        const tip = r * rad(step) * 0.5 * size
        d += starOutline(x, y, tip, tip * 0.62, points, a)
      }
    }
    return d
  })
}

/** A pointed niche, standing on `bottom`. */
export function arch(cx: number, width: number, top: number, bottom: number): string {
  const half = width / 2
  const rise = width * 0.62
  const spring = top + rise
  const f = (n: number) => n.toFixed(1)
  return (
    `M${f(cx - half)},${f(bottom)}V${f(spring)}` +
    `C${f(cx - half)},${f(spring - rise * 0.56)} ${f(cx - half * 0.5)},${f(top + rise * 0.24)} ${f(cx)},${f(top)}` +
    `C${f(cx + half * 0.5)},${f(top + rise * 0.24)} ${f(cx + half)},${f(spring - rise * 0.56)} ${f(cx + half)},${f(spring)}` +
    `V${f(bottom)}Z`
  )
}
