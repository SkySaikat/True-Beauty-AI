import type { Parts } from '../analysis'
import { srgbToLab, type Lab } from '../analysis/core'

// New hair and top colours on the person's own photo. Pure colour maths, no DOM.
// The photo's own light and texture stay: each pixel keeps its place between shadow and shine, in a new hue and depth.

/** One recolourable part of a photo: which pixels, how much of each, and what colour they are now. */
export type Layer = { at: Uint32Array; weight: Float32Array; lab: Float32Array; middle: Lab }

// Steps of L* a tint can lighten by before shadows go flat and a pale rim shows, judged by eye on the sample photo. FIRST GUESSES.
const MAX_LIFT = { hair: 22, clothes: 30 }
// hair keeps more of its own warm and cool strands than dyed fabric does
const OWN_COLOUR = { hair: 0.45, clothes: 0.25 }
// Where the mask fades in: against what is around it, and against skin. Loose hair needs a long fade, a sleeve ends sharply.
const EDGE: Record<'hair' | 'clothes', { outside: [number, number]; skin: number }> = {
  hair: { outside: [0.3, 1], skin: 0.3 },
  clothes: { outside: [0.15, 0.65], skin: 0.06 },
}
const MIN_SHARE = 0.01 // of the photo; less than this is not worth recolouring
const LIGHTEST = 93 // leaves room above white fabric for its folds

const ramp = (x: number, lo: number, hi: number) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

const hexToLab = (hex: string): Lab => {
  const n = parseInt(hex.slice(1), 16)
  return srgbToLab([n >> 16, (n >> 8) & 255, n & 255])
}

/** Mean of the square around each pixel. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, lines: number, length: number, step: number, next: number) => {
    const to = new Float32Array(from.length)
    for (let l = 0; l < lines; l++) {
      const o = l * next
      let sum = 0, n = 0
      for (let i = 0; i < Math.min(r, length); i++) { sum += from[o + i * step]!; n++ }
      for (let i = 0; i < length; i++) {
        if (i + r < length) { sum += from[o + (i + r) * step]!; n++ }
        if (i - r > 0) { sum -= from[o + (i - r - 1) * step]!; n-- }
        to[o + i * step] = sum / n
      }
    }
    return to
  }
  return pass(pass(src, h, w, 1, w), w, h, w, 1)
}

/** Guided filter (He, Sun and Tang 2010): bends a coarse mask to the edges in the photo, so loose strands are found. */
function followEdges(mask: Float32Array, light: Float32Array, w: number, h: number, r: number, eps: number) {
  const mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]!)
  const mI = blur(light, w, h, r), mP = blur(mask, w, h, r)
  const a = blur(mul(light, mask), w, h, r), vI = blur(mul(light, light), w, h, r)
  const b = new Float32Array(a.length)
  for (let i = 0; i < a.length; i++) {
    a[i] = (a[i]! - mI[i]! * mP[i]!) / (vI[i]! - mI[i]! ** 2 + eps)
    b[i] = mP[i]! - a[i]! * mI[i]!
  }
  const mA = blur(a, w, h, r), mB = blur(b, w, h, r)
  return mA.map((v, i) => v * light[i]! + mB[i]!)
}

/** Reads a photo once, so each colour after that is quick. A part is null when there is too little of it to recolour. */
export function readLayers(px: Uint8ClampedArray, parts: Parts): Record<'hair' | 'clothes', Layer | null> {
  const { width: w, height: h, skin } = parts
  const light = new Float32Array(w * h)
  for (let i = 0; i < light.length; i++) light[i] = (0.2126 * px[i * 4]! + 0.7152 * px[i * 4 + 1]! + 0.0722 * px[i * 4 + 2]!) / 255
  const r = Math.max(2, Math.round(Math.max(w, h) / 128))

  const layer = (kind: 'hair' | 'clothes'): Layer | null => {
    const sure = parts[kind], soft = followEdges(sure, light, w, h, r, 1e-3)
    const at: number[] = [], weight: number[] = [], core: Lab[] = []
    const lab: number[] = []
    for (let i = 0; i < soft.length; i++) {
      // exactly zero wherever skin is at least as likely: skin is never touched
      const k = ramp(soft[i]!, ...EDGE[kind].outside) * ramp(sure[i]! - skin[i]!, 0, EDGE[kind].skin)
      if (k < 0.004) continue
      const c = srgbToLab([px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!])
      at.push(i)
      weight.push(k)
      lab.push(...c)
      if (k > 0.95) core.push(c)
    }
    if (core.length < w * h * MIN_SHARE) return null
    // depth is read from the lit strands or folds, which is what an eye calls the colour; the rest is their shadow
    const mid = (n: 0 | 1 | 2) => Float32Array.from(core, (c) => c[n]).sort()[Math.floor(core.length * (n ? 0.5 : 0.8))]!
    return { at: Uint32Array.from(at), weight: Float32Array.from(weight), lab: Float32Array.from(lab), middle: [mid(0), mid(1), mid(2)] }
  }
  return { hair: layer('hair'), clothes: layer('clothes') }
}

/** False when the colour is so much lighter than what is there that a tint would look painted on. */
export const canShow = (kind: 'hair' | 'clothes', layer: Layer, hex: string) => hexToLab(hex)[0] - layer.middle[0] <= MAX_LIFT[kind]

const GAMMA = Uint8ClampedArray.from({ length: 4097 }, (_, i) => {
  const l = i / 4096
  return 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055)
})
const toByte = (linear: number) => GAMMA[Math.round(Math.min(1, Math.max(0, linear)) * 4096)]!
const cube = (t: number) => (t > 6 / 29 ? t ** 3 : (116 * t - 16) / (24389 / 27))

/** Writes the part in its new colour into `px`. Only pixels of the layer are touched. */
export function recolour(px: Uint8ClampedArray, kind: 'hair' | 'clothes', { at, weight, lab, middle }: Layer, hex: string) {
  const want = hexToLab(hex)
  const top = Math.min(want[0], LIGHTEST), from = Math.max(1, middle[0]), lift = top / from, slope = Math.min(lift, 1.4), own = OWN_COLOUR[kind]
  for (let n = 0; n < at.length; n++) {
    const L = lab[n * 3]!
    // Order is kept: shadows follow the new depth, and above the middle the curve bends so shine stays shine and nothing clips.
    const l = L > from ? top + (100 - top) * (1 - Math.exp((-slope * (L - from)) / (100 - top)))
      : lift <= 1 ? L * lift : L + (top - from) * (0.35 + (0.65 * L) / from)
    // colour fades towards black and towards white, as on the real thing
    const full = l <= top ? l / top : (100 - l) / (100 - top)
    const a = want[1] * full + (lab[n * 3 + 1]! - middle[1]) * own
    const b = want[2] * full + (lab[n * 3 + 2]! - middle[2]) * own
    const fy = (l + 16) / 116
    const x = cube(fy + a / 500) * 0.95047, y = cube(fy), z = cube(fy - b / 200) * 1.08883
    const i = at[n]! * 4, k = weight[n]!
    px[i] = px[i]! + k * (toByte(3.2404542 * x - 1.5371385 * y - 0.4985314 * z) - px[i]!)
    px[i + 1] = px[i + 1]! + k * (toByte(-0.969266 * x + 1.8760108 * y + 0.041556 * z) - px[i + 1]!)
    px[i + 2] = px[i + 2]! + k * (toByte(0.0556434 * x - 0.2040259 * y + 1.0572252 * z) - px[i + 2]!)
  }
}
