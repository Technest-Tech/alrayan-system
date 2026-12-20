const MAX_SIDE = 520
/** The server refuses anything longer; see CertificateDesignRules in the API. */
const MAX_LENGTH = 400_000

async function draw(file: File, side: number): Promise<{ canvas: HTMLCanvasElement; context: CanvasRenderingContext2D }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas is not available')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { canvas, context }
}

/** A logo, small enough to be kept inside the certificate itself. */
export async function readLogo(file: File): Promise<string> {
  for (let side = MAX_SIDE; side >= 130; side = Math.round(side * 0.75)) {
    const { canvas } = await draw(file, side)
    const uri = canvas.toDataURL('image/png')
    if (uri.length <= MAX_LENGTH) return uri
  }
  throw new Error('The image is too large')
}

/**
 * Turn a photo or scan of a signature into ink on nothing: the paper becomes
 * transparent and the margins are cut, so it sits on the line of any template
 * and takes its colour. A picture that already has a transparent background is
 * kept as it is.
 *
 * Exported for the tests, which run it on plain pixel data.
 */
export function extractInk(pixels: Uint8ClampedArray, width: number, height: number): { left: number; top: number; right: number; bottom: number } | null {
  let transparent = 0
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 128) transparent++
  const hasAlpha = transparent > (width * height) / 10

  if (!hasAlpha) {
    // The paper is whatever is brightest most of the time: a photo is rarely white.
    const histogram = new Uint32Array(256)
    for (let i = 0; i < pixels.length; i += 4) {
      histogram[Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2])]++
    }
    let seen = 0
    let paper = 0
    while (paper < 255 && seen < (width * height) / 2) seen += histogram[paper++]
    const full = paper * 0.45
    const none = paper * 0.82
    for (let i = 0; i < pixels.length; i += 4) {
      const light = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]
      pixels[i + 3] = Math.round(255 * Math.min(1, Math.max(0, (none - light) / (none - full))))
    }
  }

  const box = { left: width, top: height, right: -1, bottom: -1 }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 0
      if (pixels[i + 3] > 60) {
        box.left = Math.min(box.left, x)
        box.right = Math.max(box.right, x)
        box.top = Math.min(box.top, y)
        box.bottom = Math.max(box.bottom, y)
      }
    }
  }
  return box.right < 0 ? null : box
}

export async function readSignature(file: File): Promise<string> {
  const { canvas, context } = await draw(file, MAX_SIDE * 1.5)
  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const box = extractInk(image.data, canvas.width, canvas.height)
  if (!box) throw new Error('No signature found in the image')

  const cut = document.createElement('canvas')
  cut.width = box.right - box.left + 1
  cut.height = box.bottom - box.top + 1
  cut.getContext('2d')?.putImageData(image, -box.left, -box.top)
  const uri = cut.toDataURL('image/png')
  if (uri.length > MAX_LENGTH) throw new Error('The image is too large')
  return uri
}
