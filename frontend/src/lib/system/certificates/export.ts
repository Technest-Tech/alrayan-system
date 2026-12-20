import type { FontKey } from './design'
import { embeddedFontCss, toDataUri } from './fonts'

/** A4 landscape at 300 dpi, the resolution printers ask for. */
const PRINT_WIDTH = 3508
const PRINT_HEIGHT = 2480

/**
 * The certificate as an SVG file that depends on nothing: a drawing handed to a
 * canvas may not load fonts or images, so both are written into it.
 */
export async function standaloneSvg(svg: SVGSVGElement, font: FontKey): Promise<string> {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.removeAttribute('class')
  copy.removeAttribute('style')
  copy.setAttribute('width', String(PRINT_WIDTH))
  copy.setAttribute('height', String(PRINT_HEIGHT))

  await Promise.all(Array.from(copy.querySelectorAll('image')).map(async (image) => {
    const href = image.getAttribute('href')
    if (href && !href.startsWith('data:')) image.setAttribute('href', await toDataUri(href))
  }))

  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  style.textContent = await embeddedFontCss(font)
  copy.prepend(style)

  return new XMLSerializer().serializeToString(copy)
}

async function toCanvas(svg: SVGSVGElement, font: FontKey): Promise<HTMLCanvasElement> {
  const source = await standaloneSvg(svg, font)
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  await image.decode()
  // Safari reports the image as ready before the fonts inside it are.
  await new Promise((resolve) => setTimeout(resolve, 150))

  const canvas = document.createElement('canvas')
  canvas.width = PRINT_WIDTH
  canvas.height = PRINT_HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available')
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, PRINT_WIDTH, PRINT_HEIGHT)
  context.drawImage(image, 0, 0, PRINT_WIDTH, PRINT_HEIGHT)
  return canvas
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the file'))), type, quality)
  })
}

/** PDF text strings are UTF-16 when they hold more than plain Latin letters. */
function pdfString(text: string): string {
  let hex = 'FEFF'
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, '0')
  return `<${hex}>`
}

/** A one-page A4 landscape PDF around a JPEG. */
export function pdfFromJpeg(jpeg: Uint8Array, width: number, height: number, title: string): Blob {
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part
    parts.push(bytes)
    length += bytes.length
  }
  const object = (body: () => void) => {
    offsets.push(length)
    write(`${offsets.length} 0 obj\n`)
    body()
    write('\nendobj\n')
  }

  const page = 'q 841.89 0 0 595.28 0 0 cm /Im0 Do Q'
  write('%PDF-1.4\n')
  object(() => write('<< /Type /Catalog /Pages 2 0 R >>'))
  object(() => write('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'))
  object(() => write('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>'))
  object(() => write(`<< /Length ${page.length} >>\nstream\n${page}\nendstream`))
  object(() => {
    write(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
    write(jpeg)
    write('\nendstream')
  })
  object(() => write(`<< /Title ${pdfString(title)} >>`))

  const table = length
  write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`)
  for (const offset of offsets) write(`${String(offset).padStart(10, '0')} 00000 n \n`)
  write(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF`)

  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Some browsers start reading the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** "CRT-2026-00012 Maryam Haddad", without the characters file systems refuse. */
export function fileStem(number: string | null, studentName: string): string {
  return [number, studentName].filter(Boolean).join(' ').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'certificate'
}

export async function downloadPdf(svg: SVGSVGElement, font: FontKey, stem: string): Promise<void> {
  const canvas = await toCanvas(svg, font)
  const jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', 0.95)).arrayBuffer())
  save(pdfFromJpeg(jpeg, canvas.width, canvas.height, stem), `${stem}.pdf`)
}

export async function downloadImage(svg: SVGSVGElement, font: FontKey, stem: string): Promise<void> {
  save(await toBlob(await toCanvas(svg, font), 'image/png'), `${stem}.png`)
}

/** Print the drawing itself rather than a picture of it, so it is as sharp as the printer. */
export async function printCertificate(svg: SVGSVGElement, font: FontKey, stem: string): Promise<void> {
  const source = await standaloneSvg(svg, font)
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)

  const view = frame.contentWindow
  const page = frame.contentDocument
  if (!view || !page) {
    frame.remove()
    throw new Error('Could not open the print view')
  }
  page.open()
  page.write(
    '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    '@page{size:A4 landscape;margin:0}html,body{margin:0;padding:0}' +
    'svg{display:block;width:297mm;height:209.9mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    `</style></head><body>${source}</body></html>`,
  )
  page.close()
  // The name the browser offers when the person saves as PDF from there.
  page.title = stem
  await page.fonts.ready
  await new Promise((resolve) => setTimeout(resolve, 250))
  view.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500))
  view.focus()
  view.print()
}
