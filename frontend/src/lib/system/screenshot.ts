/** Wide enough to stay sharp at full size on the site. */
const MAX_WIDTH = 1200

/**
 * Shrink a screenshot to a JPEG before uploading it. Phone screenshots are PNGs
 * of several megabytes, which the server may refuse for their size alone.
 *
 * Returns the size too, so the page can reserve the space before it loads.
 */
export async function prepareScreenshot(file: File): Promise<{ file: File; width: number; height: number }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_WIDTH / bitmap.width)
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))

  return {
    // Browsers give no blob for an extremely long image: send the original then.
    file: blob ? new File([blob], 'screenshot.jpg', { type: 'image/jpeg' }) : file,
    width,
    height,
  }
}
