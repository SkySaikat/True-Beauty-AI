// Runs the face-landmark model on this device. Landmarks are biometric data:
// nothing here stores, logs or sends them.
// The MediaPipe library itself sends usage metrics (not images) to Google; see its README, "Privacy Notice".

import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import type { AnalysisResult, LiveFrame, Pt } from '../types'
import { brightnessP95, buildReading, liveHint, TASKS_VISION_VERSION, type Rgb, type Samples } from './core'

// shortcut: files come from a CDN, self-host before the native apps ship
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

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

export async function loadFaceModel(): Promise<void> {
  await getModels()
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

/** `p` are the landmarks in canvas pixels. */
function sample(ctx: CanvasRenderingContext2D, data: Uint8ClampedArray, p: Pt[]) {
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

  for (const i of SKIN) {
    const c = pt(i), r = faceW * 0.045
    take('skin', pixels(ctx, data, circle(c, r), [{ x: c.x - r, y: c.y - r }, { x: c.x + r, y: c.y + r }]))
  }

  for (const eye of EYES) {
    const outline = eye.contour.map(pt), lid = polygon(outline)
    const c = pt(eye.iris[0]!)
    const r = eye.iris.slice(1).reduce((s, i) => s + dist(c, pt(i)), 0) / 4
    const d = (x: number, y: number) => Math.hypot(x - c.x, y - c.y)
    for (const rgb of pixels(ctx, data, lid, outline, (x, y) => d(x, y) > r * 1.2).rgb) samples.sclera.push(rgb)
    // Ring only: skips the pupil and the rim.
    take('eyes', pixels(ctx, data, lid, outline, (x, y) => d(x, y) > r * 0.4 && d(x, y) < r * 0.85))
  }

  // shortcut: hair is a rough band above landmark 10, use hair segmentation if real photos read forehead or wall
  const up = { x: (pt(10).x - pt(152).x) / faceH, y: (pt(10).y - pt(152).y) / faceH }
  const at = (u: number, s: number) => ({
    x: pt(10).x + up.x * faceH * u - up.y * faceW * s,
    y: pt(10).y + up.y * faceH * u + up.x * faceW * s,
  })
  const quad = [at(0.11, -0.18), at(0.11, 0.18), at(0.18, 0.18), at(0.18, -0.18)]
  take('hair', pixels(ctx, data, polygon(quad), quad))

  return { samples, samplePoints: points }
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
  const result = buildReading({ points, imageP95: brightnessP95(data), ...sample(ctx, data, points) })
  return result.kind === 'ok' ? { ...result, mesh } : result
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
