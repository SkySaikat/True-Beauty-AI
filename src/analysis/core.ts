// On-device face readings. Pure functions, no DOM.
// Styling attributes only. Never infer ethnicity, age, gender or attractiveness.

import type { Contrast, Depth, FaceShape, LiveHint, Pt, Reading, SeasonId, Undertone } from '../types'

export type Rgb = [number, number, number]
export type Lab = [number, number, number]

/** Must equal the installed @mediapipe/tasks-vision version (a test checks it). */
export const TASKS_VISION_VERSION = '1.5.0'

// TUNING TABLE. Every number here is a FIRST GUESS, to be tuned on real photos.
export const T = {
  // MediaPipe's canonical (average) mesh measures L/W 1.15, forehead/cheek 0.82, jaw/cheek 0.78.
  shape: { oblongLen: 1.28, roundLen: 1.10, squareLen: 1.22, squareJaw: 0.83, squareForehead: 0.79,
    heartForehead: 0.83, narrowJaw: 0.75, diamondForehead: 0.78, sureMargin: 0.05 },
  undertone: { warmHue: 58, coolHue: 49, oliveHue: 55, oliveChroma: 19, sureMargin: 8 }, // hue in degrees
  depth: { light: 65, medium: 45 }, // skin L*
  contrast: { hairWeight: 0.7, eyeWeight: 0.3, high: 40, low: 22 }, // L* differences
  season: { deep: 35, light: 60, warmStrongHue: 63, warmSplit: 47, coolSplit: 45 },
  quality: { scleraLumaMin: 70, imageP95Min: 90, skinLumaMax: 245 }, // 0..255
  whiteBalance: { minPixels: 40, gainMin: 0.75, gainMax: 1.35, noScleraConfidence: 0.4, maxChromaShare: 0.5 },
  hair: { minSkinDistance: 20, minShare: 0.3 }, // Lab distance from skin; share of the band that must be hair
  // Face height and centre offset as a share of the frame; tilt of the eye line in degrees.
  live: { minHeight: 0.35, maxHeight: 0.8, maxOffset: 0.18, maxTilt: 12 },
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const toLinear = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
const toSrgb = (l: number) => clamp(Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055)), 0, 255)
export const luma = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b

export function srgbToLab([R, G, B]: Rgb): Lab {
  const r = toLinear(R), g = toLinear(G), b = toLinear(B)
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047)
  const y = f(0.2126729 * r + 0.7151522 * g + 0.0721750 * b)
  const z = f((0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

export const hex = (rgb: Rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/** Per-channel median, or null when there are no pixels. */
export const medianRgb = (px: Rgb[]): Rgb | null =>
  px.length ? [0, 1, 2].map((i) => Math.round(median(px.map((p) => p[i]!)))) as Rgb : null

/** Sclera pixels to the colour of the light. Keeps the 50th-90th luminance band (drops lashes and glints). */
export function estimateWhite(pixels: Rgb[]): Rgb | null {
  if (pixels.length < T.whiteBalance.minPixels) return null
  const s = [...pixels].sort((a, b) => luma(a) - luma(b))
  return medianRgb(s.slice(Math.floor(s.length * 0.5), Math.ceil(s.length * 0.9)))
}

/** Von Kries: scale linear channels so `white` becomes neutral. Removes cast, not under/over-exposure. */
export function correctRgb(rgb: Rgb, white: Rgb): Rgb {
  const w = white.map(toLinear) as Rgb
  const y = luma(w)
  const { gainMin, gainMax } = T.whiteBalance
  return rgb.map((c, i) => toSrgb(toLinear(c) * clamp(y / Math.max(w[i]!, 1e-4), gainMin, gainMax))) as Rgb
}

const hueChroma = ([, a, b]: Lab) => ({ h: Math.atan2(b, a) * 180 / Math.PI, C: Math.hypot(a, b) })

export function classifyUndertone(lab: Lab): Undertone {
  const { h, C } = hueChroma(lab), u = T.undertone
  if (h >= u.oliveHue && C < u.oliveChroma) return 'olive'
  if (h >= u.warmHue) return 'warm'
  if (h <= u.coolHue) return 'cool'
  return 'neutral'
}

const classifyDepth = ([L]: Lab): Depth => (L > T.depth.light ? 'light' : L > T.depth.medium ? 'medium' : 'deep')

type Ratios = Reading['faceShape']['ratios']

// First matching rule wins; anything left is oval.
const SHAPE_RULES: [FaceShape, (r: Ratios, s: typeof T.shape) => boolean][] = [
  ['oblong', (r, s) => r.lengthToWidth >= s.oblongLen],
  ['square', (r, s) => r.lengthToWidth < s.squareLen && r.jawToCheek >= s.squareJaw && r.foreheadToCheek >= s.squareForehead],
  ['round', (r, s) => r.lengthToWidth < s.roundLen],
  ['heart', (r, s) => r.foreheadToCheek >= s.heartForehead && r.jawToCheek < s.narrowJaw],
  ['diamond', (r, s) => r.foreheadToCheek < s.diamondForehead && r.jawToCheek < s.narrowJaw],
]

export function classifyFaceShape(ratios: Ratios): Reading['faceShape'] {
  const s = T.shape
  const shape = SHAPE_RULES.find(([, test]) => test(ratios, s))?.[0] ?? 'oval'
  // Confidence = how far the ratios sit from the nearest threshold.
  const margin = Math.min(
    ...[s.oblongLen, s.roundLen, s.squareLen].map((t) => Math.abs(ratios.lengthToWidth - t)),
    ...[s.squareJaw, s.narrowJaw].map((t) => Math.abs(ratios.jawToCheek - t)),
    ...[s.squareForehead, s.heartForehead, s.diamondForehead].map((t) => Math.abs(ratios.foreheadToCheek - t)))
  return { shape, ratios, confidence: clamp(0.3 + 0.7 * margin / s.sureMargin, 0, 1) }
}

// MediaPipe mesh indices. Point 10 is the upper forehead, not the hairline.
const LINES = { length: [10, 152], cheek: [234, 454], forehead: [54, 284], jaw: [172, 397] } as const

/** `points` are landmarks in PIXELS; normalised coordinates would distort the ratios. */
function faceRatios(points: Pt[]): Ratios {
  const d = ([a, b]: readonly [number, number]) => Math.hypot(points[a]!.x - points[b]!.x, points[a]!.y - points[b]!.y)
  const cheek = d(LINES.cheek)
  return { lengthToWidth: d(LINES.length) / cheek, foreheadToCheek: d(LINES.forehead) / cheek,
    jawToCheek: d(LINES.jaw) / cheek }
}

/** hairL is undefined when the hair band falls outside the photo. */
export function classifyContrast(skinL: number, hairL: number | undefined, eyeL: number): Contrast {
  const c = T.contrast, eye = Math.abs(skinL - eyeL)
  const score = hairL === undefined ? eye : c.hairWeight * Math.abs(skinL - hairL) + c.eyeWeight * eye
  return score >= c.high ? 'high' : score < c.low ? 'low' : 'medium'
}

function classifySeason(skinLab: Lab, hairL: number | undefined, eyeL: number, contrast: Contrast): SeasonId {
  const s = T.season, { h } = hueChroma(skinLab), undertone = classifyUndertone(skinLab)
  const warm = undertone === 'warm' ||
    (undertone !== 'cool' && h >= (T.undertone.warmHue + T.undertone.coolHue) / 2)
  const value = (skinLab[0] + (hairL ?? eyeL) + eyeL) / 3 // overall lightness of the colouring
  if (value < s.deep) return warm ? 'deep-autumn' : 'deep-winter'
  if (value > s.light) return warm ? 'light-spring' : 'light-summer'
  if (contrast === 'high') return warm ? 'clear-spring' : 'clear-winter'
  if (contrast === 'low') return warm ? 'soft-autumn' : 'soft-summer'
  if (warm) return h >= s.warmStrongHue && value >= s.warmSplit ? 'warm-spring' : 'warm-autumn'
  return value < s.coolSplit ? 'cool-winter' : 'cool-summer'
}

// Exposure is judged on the whites of the eyes (or the brightest parts of the image),
// never on skin darkness, so deep skin is not reported as a dark photo.
function qualityProblem(scleraLuma: number | null, imageP95: number, skinLuma: number): string | null {
  const q = T.quality
  const tooDark = scleraLuma === null ? imageP95 < q.imageP95Min : scleraLuma < q.scleraLumaMin
  if (tooDark) return 'Your photo is too dark. Face a window or a brighter light and try again.'
  if (skinLuma > q.skinLumaMax) return 'Your photo is washed out by the light. Step back from direct light and try again.'
  return null
}

/** 95th percentile brightness of RGBA data, reading every 7th pixel. */
export function brightnessP95(data: Uint8ClampedArray): number {
  const l: number[] = []
  for (let i = 0; i < data.length; i += 4 * 7) l.push(luma([data[i]!, data[i + 1]!, data[i + 2]!]))
  l.sort((a, b) => a - b)
  return l[Math.floor(l.length * 0.95)] ?? 0
}

export type Samples = { skin: Rgb[]; sclera: Rgb[]; eyes: Rgb[]; hair: Rgb[] }

export function buildReading({ points, samples, imageP95, samplePoints }: {
  points: Pt[] // pixels
  samples: Samples
  imageP95: number
  samplePoints: Reading['samplePoints']
}): { kind: 'ok'; reading: Reading } | { kind: 'poor-photo'; reason: string } {
  const skinRgb = medianRgb(samples.skin), eyeRgb = medianRgb(samples.eyes)
  if (!skinRgb || !eyeRgb) {
    return { kind: 'poor-photo', reason: 'I could not see your skin and eyes clearly. Look straight at the camera with your eyes open.' }
  }
  const rawSkinLab = srgbToLab(skinRgb)
  // The band above the forehead also catches forehead on short hair or a high hairline: keep only what is not skin.
  const notSkin = samples.hair.filter((px) => {
    const lab = srgbToLab(px)
    return Math.hypot(lab[0] - rawSkinLab[0], lab[1] - rawSkinLab[1], lab[2] - rawSkinLab[2]) > T.hair.minSkinDistance
  })
  const hairRgb = notSkin.length >= samples.hair.length * T.hair.minShare ? medianRgb(notSkin) : null
  // Eye whites only show the colour of the light when they are clean. On a small or shadowed eye they pick up
  // lid and skin, and correcting against that turns skin grey. Trust them only when they are far less coloured than skin.
  const seen = estimateWhite(samples.sclera)
  const white = seen && hueChroma(srgbToLab(seen)).C < hueChroma(rawSkinLab).C * T.whiteBalance.maxChromaShare ? seen : null
  const reason = qualityProblem(white && luma(white), imageP95, luma(skinRgb))
  if (reason) return { kind: 'poor-photo', reason }

  const swatch = (rgb: Rgb) => ({ hex: hex(rgb), lab: srgbToLab(rgb) })
  // Without usable sclera the "corrected" skin is the raw one, at low confidence.
  const skin = swatch(white ? correctRgb(skinRgb, white) : skinRgb)
  const hair = hairRgb && swatch(hairRgb), eyes = swatch(eyeRgb)
  // Compare like with like: all three L* values are uncorrected.
  const contrast = classifyContrast(rawSkinLab[0], hair?.lab[0], eyes.lab[0])
  const u = T.undertone, { h } = hueChroma(skin.lab)
  const margin = Math.min(Math.abs(h - u.warmHue), Math.abs(h - u.coolHue))

  return { kind: 'ok', reading: {
    faceShape: classifyFaceShape(faceRatios(points)),
    skin, hair, eyes,
    undertone: classifyUndertone(skin.lab),
    undertoneConfidence: clamp(0.3 + 0.7 * margin / u.sureMargin, 0, 1) * (white ? 1 : T.whiteBalance.noScleraConfidence),
    depth: classifyDepth(skin.lab),
    contrast,
    season: classifySeason(skin.lab, hair?.lab[0], eyes.lab[0], contrast),
    whiteBalanced: white !== null,
    samplePoints,
  } }
}

/** One hint for a camera frame, most useful first. `mesh` is normalised; width and height are the frame's. */
export function liveHint(mesh: Pt[], width: number, height: number, imageP95: number): LiveHint | null {
  const t = T.live
  if (imageP95 < T.quality.imageP95Min) return 'more-light'
  const top = mesh[10]!, chin = mesh[152]!, left = mesh[234]!, right = mesh[454]!
  const size = Math.hypot((chin.x - top.x) * width, (chin.y - top.y) * height) / height
  const wide = Math.abs(right.x - left.x)
  if (size > t.maxHeight || wide > 0.9) return 'move-back'
  if (size < t.minHeight) return 'come-closer'
  if (Math.abs((left.x + right.x) / 2 - 0.5) > t.maxOffset || Math.abs((top.y + chin.y) / 2 - 0.5) > t.maxOffset) return 'centre'
  const a = mesh[33]!, b = mesh[263]! // outer eye corners
  const tilt = Math.atan2(Math.abs((b.y - a.y) * height), Math.abs((b.x - a.x) * width)) * 180 / Math.PI
  return tilt > t.maxTilt ? 'hold-level' : null
}
