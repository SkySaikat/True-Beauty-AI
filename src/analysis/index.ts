// Runs the face-landmark and hair/skin segmentation models on this device. Landmarks and masks are biometric data:
// nothing here stores, logs or sends them.
// The MediaPipe library itself sends usage metrics (not images) to Google; see its README, "Privacy Notice".

import { FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'
import type { AnalysisResult, Box, LiveFrame, Pt, Reading } from '../types'
import {
  brightnessP95, buildReading, detailEnergy, liveHint, luma, medianRgb, srgbToLab, strandCoherence, T,
  TASKS_VISION_VERSION, type FaceZone, type Grid, type Hair, type HairMask, type Rgb, type Samples, type SkinPatches,
} from './core'

// shortcut: files come from a CDN, self-host before the native apps ship
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
// 16 MB. Category mask: 0 background, 1 hair, 2 body skin, 3 face skin, 4 clothes, 5 accessories.
const SEGMENTER = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite'
const HAIR = 1, BODY_SKIN = 2, FACE_SKIN = 3, CLOTHES = 4

const MAX_SIDE = 1024
const FRAME_MS = 66 // about 15 frames a second

export const MESH_CONTOURS: [number, number][] =
  FaceLandmarker.FACE_LANDMARKS_CONTOURS.map((c) => [c.start, c.end])

let models: Promise<{ still: FaceLandmarker; live: FaceLandmarker }> | undefined

async function createModels() {
  const files = await FilesetResolver.forVisionTasks(WASM)
  const create = (runningMode: 'IMAGE' | 'VIDEO', numFaces: number) => {
    const withDelegate = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode, numFaces,
    })
    return withDelegate('GPU').catch(() => withDelegate('CPU'))
  }
  // One after the other, so the second load finds the model file in the browser cache.
  const still = await create('IMAGE', 2)
  return { still, live: await create('VIDEO', 1) }
}

const getModels = () => (models ??= createModels().catch((cause) => {
  models = undefined // so the next call tries again
  throw new Error('The face reader could not load. Check your connection and try again.', { cause })
}))

let segmenter: Promise<ImageSegmenter | null> | undefined

async function createSegmenter() {
  const files = await FilesetResolver.forVisionTasks(WASM)
  const withDelegate = (delegate: 'GPU' | 'CPU') => ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: SEGMENTER, delegate }, runningMode: 'IMAGE',
    outputCategoryMask: true, outputConfidenceMasks: true,
  })
  return withDelegate('GPU').catch(() => withDelegate('CPU'))
}

// null when it cannot load: the reading then goes on without hair signals, and the next photo tries again.
const getSegmenter = () => (segmenter ??= createSegmenter().catch(() => {
  segmenter = undefined
  return null
}))

export async function loadFaceModel(): Promise<void> {
  await getModels()
  void getSegmenter() // not awaited: the camera does not need it, analyzePhoto does
}

/** Segmentation label at a canvas position. */
type LabelAt = (x: number, y: number) => number

async function segment(canvas: HTMLCanvasElement): Promise<LabelAt | null> {
  const model = await getSegmenter()
  if (!model) return null
  try {
    const result = model.segment(canvas)
    const mask = result.categoryMask
    if (!mask) return null
    const w = mask.width, h = mask.height, labels = mask.getAsUint8Array().slice()
    result.close()
    return (x, y) => labels[Math.floor(y / canvas.height * h) * w + Math.floor(x / canvas.width * w)] ?? 0
  } catch {
    return null
  }
}

/** How sure the model is, 0..1, that each pixel is hair, clothes or skin. */
export type Parts = { width: number; height: number; hair: Float32Array; clothes: Float32Array; skin: Float32Array }

/** Soft masks for recolouring a photo. Kept in memory by the caller, never stored. */
export async function findParts(photo: HTMLCanvasElement): Promise<Parts> {
  const model = await getSegmenter()
  if (!model) throw new Error('The hair and clothes finder could not load.')
  const result = model.segment(photo)
  try {
    const masks = result.confidenceMasks!
    const read = (label: number) => masks[label]!.getAsFloat32Array().slice()
    const skin = read(FACE_SKIN)
    read(BODY_SKIN).forEach((v, i) => (skin[i]! += v))
    return { width: masks[HAIR]!.width, height: masks[HAIR]!.height, hair: read(HAIR), clothes: read(CLOTHES), skin }
  } finally {
    result.close()
  }
}

/** Pixels of the canvas inside `path`, with where each was read. */
function pixels(
  ctx: CanvasRenderingContext2D, data: Uint8ClampedArray, path: Path2D, outline: Pt[],
  keep: (x: number, y: number) => boolean = () => true,
) {
  const rgb: Rgb[] = [], at: Pt[] = [], { width, height } = ctx.canvas
  const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y)
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(height, Math.max(...ys)); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(width, Math.max(...xs)); x++)
      if (ctx.isPointInPath(path, x + 0.5, y + 0.5) && keep(x + 0.5, y + 0.5)) {
        const i = (y * width + x) * 4
        rgb.push([data[i]!, data[i + 1]!, data[i + 2]!])
        at.push({ x: (x + 0.5) / width, y: (y + 0.5) / height })
      }
  return { rgb, at }
}

function polygon(pts: Pt[]) {
  const path = new Path2D()
  for (const q of pts) path.lineTo(q.x, q.y)
  path.closePath()
  return path
}

function circle(c: Pt, r: number) {
  const path = new Path2D()
  path.arc(c.x, c.y, r, 0, 2 * Math.PI)
  return path
}

const EYES = [ // contour + iris (centre, then 4 rim points) for each eye
  { contour: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], iris: [468, 469, 470, 471, 472] },
  { contour: [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382], iris: [473, 474, 475, 476, 477] },
]
const SKIN = [50, 280, 151] // both cheeks, forehead

const FACE_ZONES: Record<FaceZone, { at: number; w: number; h: number }> = { // size in face widths
  forehead: { at: 151, w: 0.36, h: 0.12 },
  nose: { at: 5, w: 0.13, h: 0.2 },
  chin: { at: 199, w: 0.2, h: 0.1 },
  'left-cheek': { at: 50, w: 0.17, h: 0.17 }, // swapped below if the photo is mirrored
  'right-cheek': { at: 280, w: 0.17, h: 0.17 },
}
const LOWER_LIDS = [145, 374]

/** Face skin at a fixed scale, so the fine measures do not depend on the photo's resolution. */
function lookAtSkin(canvas: HTMLCanvasElement, p: Pt[], labelAt: LabelAt | null) {
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const faceW = Math.hypot(p[234]!.x - p[454]!.x, p[234]!.y - p[454]!.y)
  const scale = T.facePx / faceW
  const face = document.createElement('canvas')
  face.width = Math.round((x1 - x0) * scale)
  face.height = Math.round((y1 - y0) * scale)
  const ctx = face.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, -x0 * scale, -y0 * scale, canvas.width * scale, canvas.height * scale)
  const data = ctx.getImageData(0, 0, face.width, face.height).data

  // `c`, w and h are canvas pixels.
  const grid = (c: Pt, w: number, h: number, skinOnly = true): Grid<Rgb> => {
    const gw = Math.round(w * scale), gh = Math.round(h * scale)
    const gx = Math.round((c.x - w / 2 - x0) * scale), gy = Math.round((c.y - h / 2 - y0) * scale)
    const px: (Rgb | null)[] = []
    for (let y = gy; y < gy + gh; y++)
      for (let x = gx; x < gx + gw; x++) {
        const i = (y * face.width + x) * 4
        const inside = x >= 0 && y >= 0 && x < face.width && y < face.height && data[i + 3] === 255
        const kept = inside && (!skinOnly || !labelAt || labelAt(x0 + (x + 0.5) / scale, y0 + (y + 0.5) / scale) === FACE_SKIN)
        px.push(kept ? [data[i]!, data[i + 1]!, data[i + 2]!] : null)
      }
    return { w: gw, h: gh, px }
  }
  const box = (c: Pt, w: number, h: number): Box => {
    const x = Math.max(0, (c.x - w / 2) / canvas.width), y = Math.max(0, (c.y - h / 2) / canvas.height)
    return { x, y, w: Math.min(1, (c.x + w / 2) / canvas.width) - x, h: Math.min(1, (c.y + h / 2) / canvas.height) - y }
  }

  const patches: SkinPatches = { underEyes: [] }
  const zones: Reading['zones'] = {}
  const mirrored = p[50]!.x > p[280]!.x
  for (const name of Object.keys(FACE_ZONES) as FaceZone[]) {
    const z = FACE_ZONES[name]
    const zone = !mirrored || !name.endsWith('cheek') ? name : name === 'left-cheek' ? 'right-cheek' : 'left-cheek'
    patches[zone] = grid(p[z.at]!, z.w * faceW, z.h * faceW)
    zones[zone] = box(p[z.at]!, z.w * faceW, z.h * faceW)
  }
  const lids = LOWER_LIDS.map((i) => p[i]!)
  const w = 0.16 * faceW, h = 0.06 * faceW
  patches.underEyes = lids.map((l) => ({
    under: grid({ x: l.x, y: l.y + 0.07 * faceW }, w, h),
    below: grid({ x: l.x, y: l.y + 0.17 * faceW }, w, h),
  }))
  const [a, b] = [lids[0]!, lids[1]!]
  zones['under-eyes'] = box({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 0.07 * faceW }, Math.abs(a.x - b.x) + w, h)

  const whole = grid({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, x1 - x0, y1 - y0, false)
  const all = whole.px.filter((c) => c !== null)
  const cheekL = (zone: FaceZone) => {
    const m = medianRgb(patches[zone]!.px.filter((c) => c !== null))
    return m && srgbToLab(m)[0]
  }
  const left = cheekL('left-cheek'), right = cheekL('right-cheek')
  return { patches, zones, stats: {
    facePx: faceW,
    sharpness: detailEnergy(whole) ?? 0,
    sideDelta: left === null || right === null ? 0 : Math.abs(left - right),
    clipped: all.filter((c) => luma(c) > 250).length / Math.max(1, all.length),
  } }
}

/** The hair mask around the head, in cells a 64th of the face wide, with the colour of its inner cells. */
function lookAtHair(canvas: HTMLCanvasElement, data: Uint8ClampedArray, p: Pt[], labelAt: LabelAt) {
  const faceW = Math.abs(p[454]!.x - p[234]!.x), cell = faceW / 64
  const cx = (p[234]!.x + p[454]!.x) / 2
  const x0 = Math.max(0, cx - 1.6 * faceW), x1 = Math.min(canvas.width, cx + 1.6 * faceW)
  const y0 = Math.max(0, p[10]!.y - 1.2 * faceW), y1 = Math.min(canvas.height, p[152]!.y + 2 * faceW)
  const w = Math.max(1, Math.floor((x1 - x0) / cell)), h = Math.max(1, Math.floor((y1 - y0) / cell))
  const centre = (i: number) => ({ x: x0 + (i % w + 0.5) * cell, y: y0 + (Math.floor(i / w) + 0.5) * cell })
  const mask: HairMask = {
    w, h,
    px: Array.from({ length: w * h }, (_, i) => {
      const c = centre(i)
      return labelAt(c.x, c.y) === HAIR ? true : null
    }),
    face: {
      left: (Math.min(p[234]!.x, p[454]!.x) - x0) / cell, right: (Math.max(p[234]!.x, p[454]!.x) - x0) / cell,
      top: (p[10]!.y - y0) / cell, chin: (p[152]!.y - y0) / cell,
    },
  }

  const rgbAt = (x: number, y: number): Rgb => {
    const i = (Math.floor(y) * canvas.width + Math.floor(x)) * 4
    return [data[i]!, data[i + 1]!, data[i + 2]!]
  }
  const rgb: Rgb[] = [], at: Pt[] = []
  let left = w, right = -1, top = h, bottom = -1
  mask.px.forEach((on, i) => {
    if (!on) return
    const x = i % w, y = Math.floor(i / w)
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    // Inner cells only: the rim of the mask mixes hair with wall and skin.
    if (x > 0 && x < w - 1 && mask.px[i - 1] && mask.px[i + 1] && mask.px[i - w] && mask.px[i + w]) {
      const c = centre(i)
      rgb.push(rgbAt(c.x, c.y))
      at.push({ x: c.x / canvas.width, y: c.y / canvas.height })
    }
  })
  const box: Box | null = right < 0 ? null : {
    x: (x0 + left * cell) / canvas.width, y: (y0 + top * cell) / canvas.height,
    w: (right - left + 1) * cell / canvas.width, h: (bottom - top + 1) * cell / canvas.height,
  }

  // Strands are read over the hair's box at the same scale as the skin.
  let coherence: number | null = null
  if (box) {
    const step = Math.max(1, faceW / T.facePx)
    const gw = Math.floor(box.w * canvas.width / step), gh = Math.floor(box.h * canvas.height / step)
    const px = Array.from({ length: gw * gh }, (_, i) => {
      const x = box.x * canvas.width + (i % gw) * step, y = box.y * canvas.height + Math.floor(i / gw) * step
      return labelAt(x, y) === HAIR ? luma(rgbAt(x, y)) : null
    })
    coherence = strandCoherence({ w: gw, h: gh, px })
  }
  const hair: Hair = { mask, rgb, coherence }
  return { hair, at, box }
}

/** `p` are the landmarks in canvas pixels. */
function sample(ctx: CanvasRenderingContext2D, data: Uint8ClampedArray, p: Pt[], labelAt: LabelAt | null) {
  const pt = (i: number) => p[i]!
  const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
  const faceW = dist(pt(234), pt(454)), faceH = dist(pt(10), pt(152))
  const samples: Samples = { skin: [], sclera: [], eyes: [], hair: [] }
  const points = { skin: [] as Pt[], hair: [] as Pt[], eyes: [] as Pt[] }

  // Keeps the pixels, and five evenly spread positions for the screen to dot.
  const take = (region: keyof typeof points, got: { rgb: Rgb[]; at: Pt[] }) => {
    for (const c of got.rgb) samples[region].push(c)
    const n = Math.min(5, got.at.length)
    for (let i = 0; i < n; i++) points[region].push(got.at[Math.floor((i + 0.5) * got.at.length / n)]!)
  }

  const skinRadius = faceW * 0.045
  const skinPatch = (i: number, keep?: (x: number, y: number) => boolean) => {
    const c = pt(i), r = skinRadius
    return pixels(ctx, data, circle(c, r), [{ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y + r }], keep)
  }
  const onSkin = labelAt && SKIN.map((i) => skinPatch(i, (x, y) => labelAt(x, y) === FACE_SKIN))
  // A mask that rejects nearly everything is wrong about this face, not right about its skin.
  const useMask = onSkin && onSkin.reduce((s, g) => s + g.rgb.length, 0) > skinRadius ** 2
  for (const got of useMask ? onSkin : SKIN.map((i) => skinPatch(i))) take('skin', got)

  for (const eye of EYES) {
    const outline = eye.contour.map(pt), lid = polygon(outline)
    const c = pt(eye.iris[0]!)
    const r = eye.iris.slice(1).reduce((s, i) => s + dist(c, pt(i)), 0) / 4
    const d = (x: number, y: number) => Math.hypot(x - c.x, y - c.y)
    for (const rgb of pixels(ctx, data, lid, outline, (x, y) => d(x, y) > r * 1.2).rgb) samples.sclera.push(rgb)
    // Ring only: skips the pupil and the rim.
    take('eyes', pixels(ctx, data, lid, outline, (x, y) => d(x, y) > r * 0.4 && d(x, y) < r * 0.85))
  }

  const hair = labelAt && lookAtHair(ctx.canvas, data, p, labelAt)
  if (hair) {
    take('hair', { rgb: hair.hair.rgb, at: hair.at })
  } else {
    // No mask: a rough band above landmark 10.
    const up = { x: (pt(10).x - pt(152).x) / faceH, y: (pt(10).y - pt(152).y) / faceH }
    const at = (u: number, s: number) => ({
      x: pt(10).x + up.x * faceH * u - up.y * faceW * s,
      y: pt(10).y + up.y * faceH * u + up.x * faceW * s,
    })
    const quad = [at(0.11, -0.18), at(0.11, 0.18), at(0.18, 0.18), at(0.18, -0.18)]
    take('hair', pixels(ctx, data, polygon(quad), quad))
  }

  return { samples, samplePoints: points, hair }
}

export async function analyzePhoto(
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap,
): Promise<AnalysisResult> {
  const { still } = await getModels()
  const unreadable = { kind: 'poor-photo', reason: 'I could not open that photo. Try a different one.' } as const
  if (source instanceof HTMLImageElement) {
    try { await source.decode() } catch { return unreadable }
  }
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  if (!width || !height) return unreadable

  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)

  const faces = still.detect(canvas).faceLandmarks
  if (faces.length === 0) return { kind: 'no-face' }
  if (faces.length > 1) return { kind: 'many-faces' }

  const mesh = faces[0]!.map(({ x, y }) => ({ x, y }))
  const points = mesh.map((l) => ({ x: l.x * canvas.width, y: l.y * canvas.height }))
  // under about 110 pixels across, an eye is a handful of pixels and the colours cannot be read
  if (Math.hypot(points[234]!.x - points[454]!.x, points[234]!.y - points[454]!.y) < 110) {
    return { kind: 'poor-photo', reason: 'Your face is small in this photo. Use one where your face fills most of the frame.' }
  }
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const labelAt = await segment(canvas)
  const { samples, samplePoints, hair } = sample(ctx, data, points, labelAt)
  const skin = lookAtSkin(canvas, points, labelAt)
  const zones: Reading['zones'] = { ...skin.zones, ...(hair?.box && { hair: hair.box }) }
  const imageP95 = brightnessP95(data)
  const result = buildReading({ points, imageP95, samples, samplePoints,
    looked: { patches: skin.patches, hair: hair?.hair ?? null, stats: { ...skin.stats, imageP95 }, zones } })
  return result.kind === 'ok' ? { ...result, mesh } : result
}

/** The landmarks of a photo that was already read once, for drawing on it. Kept in memory by the caller, never stored. */
export async function findMesh(photo: HTMLImageElement): Promise<Pt[] | null> {
  const { still } = await getModels()
  return still.detect(photo).faceLandmarks[0]?.map(({ x, y }) => ({ x, y })) ?? null
}

export function createLiveTracker(
  video: HTMLVideoElement, onFrame: (frame: LiveFrame | null) => void,
): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const thumb = document.createElement('canvas')
  thumb.width = thumb.height = 64
  const ctx = thumb.getContext('2d', { willReadFrequently: true })!

  const tick = (model: FaceLandmarker) => {
    if (stopped) return
    timer = setTimeout(() => tick(model), FRAME_MS) // scheduled first, so one bad frame does not end tracking
    const { videoWidth: w, videoHeight: h } = video
    if (video.readyState < 2 || !w || !h) return
    const face = model.detectForVideo(video, performance.now()).faceLandmarks[0]
    if (!face) return onFrame(null)
    const mesh = face.map(({ x, y }) => ({ x, y }))
    ctx.drawImage(video, 0, 0, 64, 64)
    onFrame({ mesh, hint: liveHint(mesh, w, h, brightnessP95(ctx.getImageData(0, 0, 64, 64).data)) })
  }

  // A load failure is reported by loadFaceModel(); the tracker just never calls back.
  getModels().then(({ live }) => tick(live), () => {})

  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
