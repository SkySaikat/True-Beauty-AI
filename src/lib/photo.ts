/** Draws a camera frame or picture onto a canvas no larger than `max` on its long side. */
export function toCanvas(source: HTMLVideoElement | HTMLImageElement, mirror: boolean, max = 1024): HTMLCanvasElement {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight
  const scale = Math.min(1, max / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')!
  if (mirror) {
    canvas.dataset.mirrored = 'true' // a selfie as the person saw it; the diary turns it back to compare with later photos
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

export function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(toCanvas(img, false))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("I couldn't open that file. Try a JPG or PNG photo."))
    }
    img.src = url
  })
}

/** Maps a point normalised to the picture onto a box that shows the picture with object-fit: cover. */
export function coverMap(srcW: number, srcH: number, boxW: number, boxH: number) {
  const scale = Math.max(boxW / srcW, boxH / srcH)
  const dx = (boxW - srcW * scale) / 2
  const dy = (boxH - srcH * scale) / 2
  return (p: { x: number; y: number }) => ({ x: p.x * srcW * scale + dx, y: p.y * srcH * scale + dy })
}
