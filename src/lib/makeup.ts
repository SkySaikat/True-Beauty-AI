import type { Makeup, Pt } from '../types'

// face mesh indices: the two edges of the lips, and the apple of each cheek with a point towards the ear
const LIPS_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
const LIPS_INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
const CHEEKS = [[50, 123], [280, 352]] as const

export const LIP_POINTS = LIPS_OUTER
export const BLUSH_POINTS = [50, 123, 280, 352]

/** Lip colour and blush for this face, on a clear canvas the size of the photo. Pixels that are not lip or cheek stay fully clear. */
export function paintMakeup(photo: HTMLImageElement, mesh: Pt[], { lip, blush }: Makeup): HTMLCanvasElement {
  const { naturalWidth: w, naturalHeight: h } = photo
  const layer = () => Object.assign(document.createElement('canvas'), { width: w, height: h })
  const at = (i: number) => ({ x: mesh[i]!.x * w, y: mesh[i]!.y * h })
  const faceW = Math.hypot(at(234).x - at(454).x, at(234).y - at(454).y)
  const out = layer()
  const result = out.getContext('2d')!

  /** The photo's own light and texture in the new colour, kept only inside `mask`. */
  const tint = (colour: string, mask: HTMLCanvasElement, hue: number, depth: number, strength: number) => {
    const c = layer()
    const ctx = c.getContext('2d')!
    ctx.drawImage(photo, 0, 0)
    ctx.fillStyle = colour
    ctx.globalCompositeOperation = 'color'
    ctx.globalAlpha = hue
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = depth
    ctx.fillRect(0, 0, w, h)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask, 0, 0)
    result.globalAlpha = strength
    result.drawImage(c, 0, 0)
  }

  if (blush) {
    const mask = layer()
    const ctx = mask.getContext('2d')!
    for (const [apple, ear] of CHEEKS) {
      const a = at(apple)
      const b = at(ear)
      ctx.save()
      ctx.translate(a.x + (b.x - a.x) * 0.08, a.y + (b.y - a.y) * 0.08)
      ctx.rotate(Math.atan2(at(454).y - at(234).y, at(454).x - at(234).x) + (apple === 50 ? 0.45 : -0.45)) // lifted towards the ear
      ctx.scale(faceW * 0.24, faceW * 0.17)
      const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      soft.addColorStop(0, 'rgb(0 0 0 / 1)')
      soft.addColorStop(0.35, 'rgb(0 0 0 / .7)')
      soft.addColorStop(0.7, 'rgb(0 0 0 / .2)')
      soft.addColorStop(1, 'rgb(0 0 0 / 0)')
      ctx.fillStyle = soft
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    tint(blush, mask, 1, 0.45, 0.5)
  }

  if (lip) {
    const mask = layer()
    const ctx = mask.getContext('2d')!
    // drawn off to the side and seen only as its shadow: a soft edge that also works where canvas has no blur filter
    ctx.shadowColor = '#000'
    ctx.shadowBlur = faceW * 0.018
    ctx.shadowOffsetX = w * 2
    ctx.beginPath()
    for (const ring of [LIPS_OUTER, LIPS_INNER]) {
      ring.forEach((i, n) => (n ? ctx.lineTo(at(i).x - w * 2, at(i).y) : ctx.moveTo(at(i).x - w * 2, at(i).y)))
      ctx.closePath()
    }
    ctx.fill('evenodd')
    tint(lip, mask, 1, 0.85, 0.6)
  }
  return out
}
