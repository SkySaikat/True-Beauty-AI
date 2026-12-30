// On-device face readings. Pure functions, no DOM.
// Styling attributes only. Never infer ethnicity, age, gender or attractiveness.

import type {
  Contrast, Depth, FaceShape, LiveHint, Pt, Reading, SeasonId, Signal, SignalId, Undertone, ZoneId,
} from '../types'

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

  // Everything below is in L*a*b* units, or pixels of a face scaled to `facePx` across. All FIRST GUESSES.
  facePx: 256,
  // [some, clear] for each signal's raw value.
  level: {
    shine: [0.04, 0.12], redness: [3, 6], 'under-eye-shadow': [6, 12], texture: [12, 28],
    spots: [5, 12], 'uneven-tone': [2.5, 4.5], frizz: [0.4, 0.75], greys: [0.05, 0.18],
  } satisfies Record<SignalId, [number, number]>,
  // The most a perfect photo is trusted for each signal.
  trust: {
    shine: 0.9, redness: 0.8, 'under-eye-shadow': 0.8, texture: 0.7,
    spots: 0.6, 'uneven-tone': 0.7, frizz: 0.55, greys: 0.6,
  } satisfies Record<SignalId, number>,
  confidentClear: 0.5, // under this confidence a signal is never reported as 'clear'
  // Each pair is [no trust, full trust]. The last two run downwards.
  photo: {
    facePx: [80, 240], sharpness: [8, 40], brightP95: [90, 150],
    sideDelta: [22, 8], clipped: [0.15, 0.02],
  },
  shine: { lighter: 12, chromaShare: 0.75, noseFactor: 1.8 }, // the nose ridge always catches some light
  detail: { clip: 30 }, // caps one Laplacian step, so a single hard edge cannot set texture or sharpness
  spots: { radius: 6, darker: 6, redder: 5, minArea: 3, maxArea: 60, maxSide: 10, zoneCount: 2 },
  greys: { lighter: 20, maxChroma: 12, allGreyL: 60, minPixels: 60 },
  frizz: { radius: 3, minOutline: 40 },
  // Cells of hair needed; reach below the chin in face heights; width plus height around the face.
  hairShape: { minCells: 150, shortDrop: 0.1, mediumDrop: 0.6, fineVolume: 0.4, thickVolume: 0.85 },
  strands: { block: 8, straight: 0.6, curly: 0.25, straightRagged: 0.3, curlyRagged: 0.55 },
  guess: { skinType: 0.6, hairShape: 0.4, hairTexture: 0.85 },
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

// ---- What the skin and hair show. Pure functions of numbers; index.ts gathers the pixels. ----

/** A rectangle of pixels in reading order. null marks a pixel that is not what is being measured. */
export type Grid<V> = { w: number; h: number; px: (V | null)[] }
export type FaceZone = Exclude<ZoneId, 'hair' | 'under-eyes'>
export type SkinPatches = Partial<Record<FaceZone, Grid<Rgb>>> & {
  /** Under each eye, and the cheek just below it: one pair per side. */
  underEyes: { under: Grid<Rgb>; below: Grid<Rgb> }[]
}
/** The hair mask around the head, with where the face sits in the same cells. */
export type HairMask = Grid<true> & { face: { left: number; right: number; top: number; chin: number } }
export type Hair = { mask: HairMask; rgb: Rgb[]; coherence: number | null }
export type PhotoStats = { facePx: number; sharpness: number; sideDelta: number; imageP95: number; clipped: number }
type Measure = { value: number; zones: ZoneId[] }

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length
const ramp = (x: number, [from, to]: number[]) => clamp((x - from!) / (to! - from!), 0, 1)
const labs = (g: Grid<Rgb> | undefined): Lab[] => (g?.px ?? []).flatMap((p) => (p ? [srgbToLab(p)] : []))
const medianLab = (px: Lab[]): Lab | null =>
  px.length ? [0, 1, 2].map((i) => median(px.map((p) => p[i]!))) as Lab : null
const zoneLabs = (patches: SkinPatches, zones: readonly FaceZone[]) =>
  zones.flatMap((zone) => { const px = labs(patches[zone]); return px.length ? [{ zone, px }] : [] })
const CHEEKS = ['left-cheek', 'right-cheek'] as const

/** 0..1: how far the light, sharpness and size of this photo let anything fine be trusted. */
export function photoQuality(s: PhotoStats): number {
  const q = T.photo
  return ramp(s.facePx, q.facePx) * ramp(s.sharpness, q.sharpness) * ramp(s.imageP95, q.brightP95) *
    ramp(s.sideDelta, q.sideDelta) * ramp(s.clipped, q.clipped)
}

/** Variance of the Laplacian of L*, over pixels whose four neighbours are also present. */
export function detailEnergy(g: Grid<Rgb>): number | null {
  const L = g.px.map((p) => (p ? srgbToLab(p)[0] : null))
  const out: number[] = []
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      const i = y * g.w + x
      const c = L[i], n = L[i - g.w], s = L[i + g.w], w = L[i - 1], e = L[i + 1]
      if (c != null && n != null && s != null && w != null && e != null) {
        out.push(clamp(4 * c - n - s - w - e, -T.detail.clip, T.detail.clip))
      }
    }
  if (!out.length) return null
  const m = mean(out)
  return mean(out.map((v) => (v - m) ** 2))
}

export function shine(patches: SkinPatches): Measure | null {
  const zones = zoneLabs(patches, ['forehead', 'nose', ...CHEEKS, 'chin'])
  const ref = medianLab(zones.flatMap((z) => z.px))
  if (!ref) return null
  const refC = Math.hypot(ref[1], ref[2])
  const shares = zones.filter((z) => z.zone !== 'chin').map(({ zone, px }) => {
    const bright = px.filter(([L, a, b]) => L > ref[0] + T.shine.lighter && Math.hypot(a, b) < refC * T.shine.chromaShare)
    return { zone, share: bright.length / px.length / (zone === 'nose' ? T.shine.noseFactor : 1) }
  })
  if (!shares.length) return null
  return { value: Math.max(...shares.map((s) => s.share)),
    zones: shares.filter((s) => s.share >= T.level.shine[0]).map((s) => s.zone) }
}

export function redness(patches: SkinPatches): Measure | null {
  const base = zoneLabs(patches, ['forehead', 'chin']).map((z) => medianLab(z.px)![1])
  const red = zoneLabs(patches, [...CHEEKS, 'nose'])
  if (!base.length || !red.length) return null
  const deltas = red.map(({ zone, px }) => ({ zone, d: medianLab(px)![1] - mean(base) }))
  return { value: Math.max(...deltas.map((d) => d.d)),
    zones: deltas.filter((d) => d.d >= T.level.redness[0]).map((d) => d.zone) }
}

export function underEyeShadow(patches: SkinPatches): Measure | null {
  const drops = patches.underEyes.flatMap(({ under, below }) => {
    const u = medianLab(labs(under)), b = medianLab(labs(below))
    return u && b ? [b[0] - u[0]] : []
  })
  return drops.length ? { value: mean(drops), zones: ['under-eyes'] } : null
}

export function texture(patches: SkinPatches): Measure | null {
  const found = (['forehead', ...CHEEKS] as const).flatMap((zone) => {
    const g = patches[zone], v = g ? detailEnergy(g) : null
    return v === null ? [] : [{ zone, v }]
  })
  if (!found.length) return null
  return { value: median(found.map((f) => f.v)),
    zones: found.filter((f) => f.v >= T.level.texture[0]).map((f) => f.zone) }
}

/** Small blobs darker or redder than the skin around them. */
function countSpots(g: Grid<Rgb>): { count: number; area: number } {
  const t = T.spots, lab = g.px.map((p) => (p ? srgbToLab(p) : null))
  const flagged = lab.map((c, i) => {
    if (!c) return false
    const x = i % g.w, y = Math.floor(i / g.w)
    let L = 0, a = 0, n = 0
    for (let v = Math.max(0, y - t.radius); v <= Math.min(g.h - 1, y + t.radius); v++)
      for (let u = Math.max(0, x - t.radius); u <= Math.min(g.w - 1, x + t.radius); u++) {
        const o = lab[v * g.w + u]
        if (o) { L += o[0]; a += o[1]; n++ }
      }
    return L / n - c[0] > t.darker || c[1] - a / n > t.redder
  })
  let count = 0
  for (let start = 0; start < flagged.length; start++) {
    if (!flagged[start]) continue
    flagged[start] = false
    const stack = [start]
    let area = 0, x0 = g.w, x1 = 0, y0 = g.h, y1 = 0
    while (stack.length) {
      const i = stack.pop()!, x = i % g.w, y = Math.floor(i / g.w)
      area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (const j of [x > 0 ? i - 1 : -1, x < g.w - 1 ? i + 1 : -1, i - g.w, i + g.w]) {
        if (flagged[j]) { flagged[j] = false; stack.push(j) }
      }
    }
    // Long thin runs are stray hairs or creases, large areas are shadow.
    if (area >= t.minArea && area <= t.maxArea && x1 - x0 < t.maxSide && y1 - y0 < t.maxSide) count++
  }
  return { count, area: lab.filter(Boolean).length }
}

/** Spots per 10,000 pixels of skin. */
export function spots(patches: SkinPatches): Measure | null {
  const found = (['forehead', ...CHEEKS, 'chin'] as const).flatMap((zone) => {
    const g = patches[zone]
    return g ? [{ zone, ...countSpots(g) }] : []
  })
  const area = found.reduce((s, f) => s + f.area, 0)
  if (!area) return null
  return { value: found.reduce((s, f) => s + f.count, 0) / area * 10000,
    zones: found.filter((f) => f.count >= T.spots.zoneCount).map((f) => f.zone) }
}

/** Spread of the zones' colour. Only a* and b* are compared: shading mostly moves L*. */
export function unevenTone(patches: SkinPatches): Measure | null {
  const found = zoneLabs(patches, ['forehead', ...CHEEKS, 'chin']).map(({ zone, px }) => ({ zone, lab: medianLab(px)! }))
  if (found.length < 3) return null
  const a = mean(found.map((f) => f.lab[1])), b = mean(found.map((f) => f.lab[2]))
  const far = found.map((f) => ({ zone: f.zone, d: Math.hypot(f.lab[1] - a, f.lab[2] - b) }))
  return { value: Math.sqrt(mean(far.map((f) => f.d ** 2))),
    zones: far.filter((f) => f.d >= T.level['uneven-tone'][0]).map((f) => f.zone) }
}

/** Cells that differ from the smoothed mask, per cell of the smoothed outline. */
export function frizz({ w, h, px }: HairMask): Measure | null {
  const r = T.frizz.radius
  const smooth = px.map((_, i) => {
    const x = i % w, y = Math.floor(i / w)
    let on = 0, n = 0
    for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++)
      for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) { n++; if (px[v * w + u]) on++ }
    return on * 2 > n
  })
  let differ = 0, outline = 0
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (smooth[i] !== Boolean(px[i])) differ++
      if (smooth[i] && !(smooth[i - 1] && smooth[i + 1] && smooth[i - w] && smooth[i + w])) outline++
    }
  return outline >= T.frizz.minOutline ? { value: differ / outline, zones: ['hair'] } : null
}

/** Share of hair pixels that are light and low in colour compared with the rest. */
export function greys(rgb: Rgb[]): Measure | null {
  const t = T.greys
  if (rgb.length < t.minPixels) return null
  const px = rgb.map(srgbToLab), mid = medianLab(px)!
  // A head that is mostly grey has no darker "rest" to compare with.
  const floor = mid[0] > t.allGreyL && Math.hypot(mid[1], mid[2]) < t.maxChroma ? t.allGreyL : mid[0] + t.lighter
  const grey = px.filter(([L, a, b]) => L > floor && Math.hypot(a, b) < t.maxChroma)
  return { value: grey.length / px.length, zones: ['hair'] }
}

/** Always all eight. A signal that could not be measured is 'none' at confidence 0. */
export function readSignals(patches: SkinPatches | null, hair: Hair | null, quality: number): Signal[] {
  const found: Record<SignalId, Measure | null> = {
    shine: patches && shine(patches),
    redness: patches && redness(patches),
    'under-eye-shadow': patches && underEyeShadow(patches),
    texture: patches && texture(patches),
    spots: patches && spots(patches),
    'uneven-tone': patches && unevenTone(patches),
    frizz: hair && frizz(hair.mask),
    greys: hair && greys(hair.rgb),
  }
  return (Object.keys(found) as SignalId[]).map((id) => {
    const m = found[id]
    if (!m) return { id, level: 'none', confidence: 0, zones: [], value: 0 }
    const confidence = T.trust[id] * quality
    const [some, clear] = T.level[id]
    const level = m.value >= clear && confidence >= T.confidentClear ? 'clear' : m.value >= some ? 'some' : 'none'
    return { id, level, confidence, zones: level === 'none' ? [] : m.zones, value: m.value }
  })
}

/** How much the strands in the hair run one way, 0..1, from blocks of luminance gradients. */
export function strandCoherence(g: Grid<number>): number | null {
  const b = T.strands.block
  let along = 0, total = 0
  for (let y0 = 0; y0 + b <= g.h; y0 += b)
    for (let x0 = 0; x0 + b <= g.w; x0 += b) {
      let xx = 0, yy = 0, xy = 0
      // Central differences: one-sided ones share a pixel and read plain noise as running diagonally.
      for (let y = y0 + 1; y < y0 + b - 1; y++)
        for (let x = x0 + 1; x < x0 + b - 1; x++) {
          const i = y * g.w + x
          const w = g.px[i - 1], e = g.px[i + 1], n = g.px[i - g.w], s = g.px[i + g.w]
          if (w == null || e == null || n == null || s == null) continue
          xx += (e - w) ** 2; yy += (s - n) ** 2; xy += (e - w) * (s - n)
        }
      along += Math.hypot(xx - yy, 2 * xy); total += xx + yy
    }
  return total ? along / total : null
}

/** Where the hair reaches, measured against the face. */
export function hairShape({ w, h, px, face }: HairMask) {
  let cells = 0, top = h, bottom = -1, left = w, right = -1
  const cheekRow = (face.top + face.chin) / 2
  px.forEach((on, i) => {
    if (!on) return
    const x = i % w, y = Math.floor(i / w)
    cells++
    top = Math.min(top, y); bottom = Math.max(bottom, y)
    if (y >= face.top && y <= cheekRow) { left = Math.min(left, x); right = Math.max(right, x) }
  })
  if (cells < T.hairShape.minCells) return null
  const faceH = face.chin - face.top, faceW = face.right - face.left
  return {
    drop: (bottom - face.chin) / faceH,
    width: right < 0 ? 1 : Math.max(1, (right - left + 1) / faceW),
    height: Math.max(0, (face.top - top) / faceH),
    cutTop: top === 0, cutBottom: bottom === h - 1,
  }
}

export function makeGuesses(signals: Signal[], hair: Hair | null, quality: number): Reading['guesses'] {
  const out: Reading['guesses'] = {}
  const oil = signals.find((s) => s.id === 'shine')
  if (oil && oil.level === 'clear' && oil.confidence >= T.guess.skinType &&
    oil.zones.includes('forehead') && oil.zones.includes('nose')) {
    const cheeks = CHEEKS.filter((c) => oil.zones.includes(c)).length
    if (cheeks === 2) out.skinType = 'oily'
    else if (cheeks === 0) out.skinType = 'combination'
  }
  const shape = hair && hairShape(hair.mask)
  if (!shape || quality < T.guess.hairShape) return out
  const t = T.hairShape
  const length = shape.drop <= t.shortDrop ? 'short' : shape.drop <= t.mediumDrop ? 'medium' : 'long'
  // Hair that runs out of the frame may be longer or fuller than what is seen.
  if (length === 'long' || !shape.cutBottom) out.hairLength = length
  const volume = shape.width - 1 + shape.height
  if (volume >= t.thickVolume) out.hairVolume = 'thick'
  else if (!shape.cutTop) out.hairVolume = volume <= t.fineVolume ? 'fine' : 'medium'
  const ragged = frizz(hair.mask)?.value, c = hair.coherence, s = T.strands
  if (quality >= T.guess.hairTexture && ragged !== undefined && c !== null) {
    if (c >= s.straight && ragged <= s.straightRagged) out.hairTexture = 'straight'
    else if (c <= s.curly && ragged >= s.curlyRagged) out.hairTexture = 'curly'
  }
  return out
}

export type Samples = { skin: Rgb[]; sclera: Rgb[]; eyes: Rgb[]; hair: Rgb[] }

export function buildReading({ points, samples, imageP95, samplePoints, looked }: {
  points: Pt[] // pixels
  samples: Samples
  imageP95: number
  samplePoints: Reading['samplePoints']
  /** What the signals are read from. hair is null when there is no hair mask. */
  looked?: { patches: SkinPatches; hair: Hair | null; stats: PhotoStats; zones: Reading['zones'] }
}): { kind: 'ok'; reading: Reading } | { kind: 'poor-photo'; reason: string } {
  const skinRgb = medianRgb(samples.skin), eyeRgb = medianRgb(samples.eyes)
  if (!skinRgb || !eyeRgb) {
    return { kind: 'poor-photo', reason: 'I could not see your skin and eyes clearly. Look straight at the camera with your eyes open.' }
  }
  const rawSkinLab = srgbToLab(skinRgb)
  // The band above the forehead also catches forehead on short hair or a high hairline: keep only what is not skin.
  // Pixels from the hair mask are already known to be hair, however close to the skin colour.
  const notSkin = looked?.hair ? samples.hair : samples.hair.filter((px) => {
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

  const quality = looked ? photoQuality(looked.stats) : 0
  const signals = readSignals(looked?.patches ?? null, looked?.hair ?? null, quality)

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
    signals,
    zones: looked?.zones ?? {},
    guesses: makeGuesses(signals, looked?.hair ?? null, quality),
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
