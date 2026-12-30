import { describe, expect, test } from 'vitest'
import pkg from '../package.json'
import {
  buildReading, classifyContrast, classifyFaceShape, classifyUndertone, correctRgb, estimateWhite,
  liveHint, srgbToLab, TASKS_VISION_VERSION, type Lab, type Rgb,
  frizz, greys, makeGuesses, photoQuality, readSignals, strandCoherence,
  type Grid, type Hair, type HairMask, type PhotoStats, type SkinPatches,
} from '../src/analysis/core'

const near = (got: Lab, want: Lab) => got.forEach((v, i) => expect(Math.abs(v - want[i]!)).toBeLessThan(0.1))
const fill = (rgb: Rgb) => Array<Rgb>(40).fill(rgb)
const pts = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i % 97, y: i % 89 }))
const read = (skin: Rgb, sclera: Rgb[]) => buildReading({
  points: pts(478), imageP95: 200, samplePoints: { skin: [], hair: [], eyes: [] },
  samples: { skin: fill(skin), sclera, hair: [], eyes: fill([40, 25, 20]) },
})

test('sRGB to Lab matches reference values', () => {
  near(srgbToLab([255, 255, 255]), [100, 0, 0])
  near(srgbToLab([0, 0, 0]), [0, 0, 0])
  near(srgbToLab([255, 0, 0]), [53.24, 80.09, 67.2])
  near(srgbToLab([119, 119, 119]), [50.03, 0, 0])
})

test('warm cast is removed: same undertone after correction', () => {
  const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)
  const enc = (l: number) => Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055))
  const cast = (rgb: Rgb) => rgb.map((c, i) => enc(Math.min(1, lin(c) * [1.15, 1, 0.7][i]!))) as Rgb
  const skin: Rgb = [198, 144, 134], sclera: Rgb = [200, 200, 200]
  const truth = classifyUndertone(srgbToLab(skin))
  expect(classifyUndertone(srgbToLab(cast(skin)))).not.toBe(truth) // the cast must be strong enough to mislead
  const white = estimateWhite(fill(cast(sclera)))!
  expect(classifyUndertone(srgbToLab(correctRgb(cast(skin), white)))).toBe(truth)
})

test('ratio sets classify to the expected face shapes', () => {
  const cases = { oval: [1.17, 0.81, 0.78], round: [1.05, 0.81, 0.79], square: [1.12, 0.84, 0.87],
    heart: [1.18, 0.87, 0.72], diamond: [1.18, 0.74, 0.72], oblong: [1.36, 0.81, 0.79] }
  for (const [want, [lengthToWidth, foreheadToCheek, jawToCheek]] of Object.entries(cases)) {
    const got = classifyFaceShape({ lengthToWidth: lengthToWidth!, foreheadToCheek: foreheadToCheek!, jawToCheek: jawToCheek! })
    expect(got.shape).toBe(want)
    expect(got.confidence).toBeGreaterThanOrEqual(0)
    expect(got.confidence).toBeLessThanOrEqual(1)
  }
})

test('golden skin is warm, rosy skin is cool', () => {
  expect(classifyUndertone([65, 12, 24])).toBe('warm')
  expect(classifyUndertone([68, 18, 11])).toBe('cool')
})

test('contrast is high for dark hair on light skin, low when close', () => {
  expect(classifyContrast(75, 15, 25)).toBe('high')
  expect(classifyContrast(40, 25, 28)).toBe('low')
})

test('deep skin in good light is not rejected as too dark; a dark photo is', () => {
  const ok = read([80, 52, 40], fill([190, 185, 180]))
  expect(ok).toMatchObject({ kind: 'ok', reading: { depth: 'deep', hair: null, whiteBalanced: true } })
  expect(read([30, 20, 16], fill([45, 42, 40]))).toMatchObject({ kind: 'poor-photo', reason: expect.stringContaining('dark') })
})

test('a reading has one of the twelve seasons', () => {
  const result = read([198, 144, 120], fill([200, 200, 200]))
  if (result.kind !== 'ok') throw new Error(result.reason)
  expect([
    'light-spring', 'warm-spring', 'clear-spring', 'light-summer', 'cool-summer', 'soft-summer',
    'soft-autumn', 'warm-autumn', 'deep-autumn', 'deep-winter', 'cool-winter', 'clear-winter',
  ]).toContain(result.reading.season)
})

test('unreadable eye whites keep the raw skin colour at lower confidence', () => {
  const lit = read([198, 144, 120], fill([200, 200, 200]))
  const unlit = read([198, 144, 120], [])
  if (lit.kind !== 'ok' || unlit.kind !== 'ok') throw new Error('expected two readings')
  expect(unlit.reading).toMatchObject({ whiteBalanced: false, skin: { hex: '#c69078' } })
  expect(unlit.reading.undertoneConfidence).toBeLessThan(lit.reading.undertoneConfidence)
})

describe('live hints', () => {
  // A level face in the middle of a square frame, `size` of the frame high.
  const face = ({ size = 0.55, cx = 0.5, tilt = 0 } = {}) => {
    const mesh = Array.from({ length: 478 }, () => ({ x: cx, y: 0.5 }))
    mesh[10] = { x: cx, y: 0.5 - size / 2 }
    mesh[152] = { x: cx, y: 0.5 + size / 2 }
    mesh[234] = { x: cx - size * 0.4, y: 0.5 }
    mesh[454] = { x: cx + size * 0.4, y: 0.5 }
    mesh[33] = { x: cx - 0.1, y: 0.45 }
    mesh[263] = { x: cx + 0.1, y: 0.45 + tilt }
    return mesh
  }
  test.each([
    [face(), 200, null],
    [face(), 40, 'more-light'],
    [face({ size: 0.2 }), 200, 'come-closer'],
    [face({ size: 0.9 }), 200, 'move-back'],
    [face({ cx: 0.8 }), 200, 'centre'],
    [face({ tilt: 0.08 }), 200, 'hold-level'],
  ])('case %#', (mesh, light, hint) => {
    expect(liveHint(mesh, 600, 600, light)).toBe(hint)
  })
})

test('the model files are fetched at the installed library version', () => {
  expect(TASKS_VISION_VERSION).toBe(pkg.dependencies['@mediapipe/tasks-vision'])
})

test('eye whites that picked up skin are not used to correct colour', () => {
  const skin: Rgb = [224, 176, 154]
  const result = read(skin, fill([205, 170, 160])) // pinkish: lid and skin, not white
  expect(result.kind === 'ok' && result.reading.whiteBalanced).toBe(false)
  expect(result.kind === 'ok' && result.reading.skin.hex).toBe('#e0b09a')
})

test('forehead caught in the hair band does not become the hair colour', () => {
  const skin: Rgb = [224, 176, 154]
  const result = buildReading({
    points: pts(478), imageP95: 200, samplePoints: { skin: [], hair: [], eyes: [] },
    samples: { skin: fill(skin), sclera: [], eyes: fill([40, 25, 20]), hair: [...fill(skin), ...fill([60, 50, 45])] },
  })
  expect(result.kind === 'ok' && result.reading.hair?.hex).toBe('#3c322d')
})

// Synthetic skin: flat patches, with whatever a test paints on them.
const SKIN_RGB: Rgb = [200, 150, 125]
const grid = (rgb: (x: number, y: number) => Rgb = () => SKIN_RGB): Grid<Rgb> =>
  ({ w: 40, h: 40, px: Array.from({ length: 1600 }, (_, i) => rgb(i % 40, Math.floor(i / 40))) })
const face = (change: Partial<SkinPatches> = {}): SkinPatches => ({
  forehead: grid(), nose: grid(), chin: grid(), 'left-cheek': grid(), 'right-cheek': grid(),
  underEyes: [{ under: grid(), below: grid() }], ...change,
})
const signal = (patches: SkinPatches, id: string, quality = 1) => readSignals(patches, null, quality).find((s) => s.id === id)!
const blobs = (colour: Rgb, at: [number, number][], r: number) => grid((x, y) =>
  at.some(([cx, cy]) => Math.hypot(x - cx, y - cy) <= r) ? colour : SKIN_RGB)
const glint = blobs([245, 238, 235], [[20, 20]], 12)

test('flat skin raises nothing, and all eight signals are always there', () => {
  const signals = readSignals(face(), null, 1)
  expect(signals).toHaveLength(8)
  expect(signals.every((s) => s.level === 'none' && s.zones.length === 0)).toBe(true)
  expect(signals.filter((s) => s.id === 'frizz' || s.id === 'greys').map((s) => s.confidence)).toEqual([0, 0])
})

test('a bright low-colour blob raises shine where it is', () => {
  expect(signal(face({ forehead: glint }), 'shine')).toMatchObject({ level: 'clear', zones: ['forehead'] })
})

test('redder cheeks raise redness', () => {
  const red = grid(() => [205, 130, 120])
  expect(signal(face({ 'left-cheek': red, 'right-cheek': red }), 'redness'))
    .toMatchObject({ level: 'clear', zones: ['left-cheek', 'right-cheek'] })
})

test('a darker under-eye raises its signal', () => {
  const dark = grid(() => [150, 110, 100])
  expect(signal(face({ underEyes: [{ under: dark, below: grid() }] }), 'under-eye-shadow'))
    .toMatchObject({ level: 'clear', zones: ['under-eyes'] })
})

test('noise raises texture and a flat patch does not', () => {
  const noisy = grid((x, y) => ((x + y) % 2 ? [212, 162, 137] : [188, 138, 113]))
  expect(signal(face({ forehead: noisy, 'left-cheek': noisy }), 'texture').level).toBe('clear')
  expect(signal(face(), 'texture').value).toBe(0)
})

test('small dark dots are counted as spots, one broad shadow is not', () => {
  const dots = blobs([130, 80, 70], [[8, 8], [30, 10], [12, 30], [30, 30]], 2)
  expect(signal(face({ 'left-cheek': dots, 'right-cheek': dots }), 'spots'))
    .toMatchObject({ level: 'clear', zones: ['left-cheek', 'right-cheek'] })
  expect(signal(face({ 'left-cheek': blobs([130, 80, 70], [[20, 20]], 15) }), 'spots').level).toBe('none')
})

test('zones of different colour raise uneven tone', () => {
  const patches = face({ forehead: grid(() => [190, 155, 110]), chin: grid(() => [200, 140, 140]) })
  expect(signal(patches, 'uneven-tone').level).not.toBe('none')
})

test('a soft, lopsided, small or badly exposed photo is trusted less', () => {
  const good: PhotoStats = { facePx: 400, sharpness: 80, sideDelta: 2, imageP95: 220, clipped: 0 }
  expect(photoQuality(good)).toBe(1)
  const bad: Partial<PhotoStats>[] = [{ facePx: 120 }, { sharpness: 15 }, { sideDelta: 18 }, { imageP95: 110 }, { clipped: 0.1 }]
  for (const change of bad) expect(photoQuality({ ...good, ...change })).toBeLessThan(0.7)
  const blurred = signal(face({ forehead: glint }), 'shine', photoQuality({ ...good, sharpness: 15 }))
  expect(blurred.level).not.toBe('clear')
  expect(blurred.confidence).toBeLessThan(0.5)
})

// A hair mask 100 cells square, around a face from column 35 to 65 and row 30 to 70.
const hairMask = (on: (x: number, y: number) => boolean): HairMask => ({
  w: 100, h: 100, px: Array.from({ length: 10000 }, (_, i) => (on(i % 100, Math.floor(i / 100)) ? true : null)),
  face: { left: 35, right: 65, top: 30, chin: 70 },
})
const cap = (bottom: number, halfWidth = 19, top = 20) => hairMask((x, y) =>
  y >= top && y <= bottom && Math.abs(x - 50) <= halfWidth && !(y > 30 && Math.abs(x - 50) < 15))
const hair = (mask: HairMask, coherence: number | null = null): Hair => ({ mask, rgb: [], coherence })

test('a ragged hair outline scores higher on frizz than a smooth one', () => {
  const ragged = hairMask((x, y) => x >= 20 && x < 80 && y >= (x % 4 < 2 ? 14 : 20) && y < 60)
  const smooth = hairMask((x, y) => x >= 20 && x < 80 && y >= 17 && y < 60)
  expect(frizz(ragged)!.value).toBeGreaterThan(frizz(smooth)!.value * 4)
})

test('light colourless strands in dark hair count as greys', () => {
  const dark = Array<Rgb>(90).fill([45, 32, 25])
  expect(greys([...dark, ...Array<Rgb>(30).fill([185, 182, 180])])!.value).toBeCloseTo(0.25)
  expect(greys(dark)!.value).toBe(0)
  expect(greys(Array<Rgb>(90).fill([190, 188, 186]))!.value).toBe(1) // a fully grey head
})

test('stripes read as coherent strands, a checker does not', () => {
  const g = (v: (x: number, y: number) => number): Grid<number> =>
    ({ w: 32, h: 32, px: Array.from({ length: 1024 }, (_, i) => v(i % 32, Math.floor(i / 32))) })
  expect(strandCoherence(g((x) => (x % 4 < 2 ? 40 : 90)))).toBeGreaterThan(0.9)
  expect(strandCoherence(g((x, y) => (((x >> 1) + (y >> 1)) % 2 ? 40 : 90)))).toBeLessThan(0.25)
})

test('hair length and volume follow where the hair reaches', () => {
  expect(makeGuesses([], hair(cap(55)), 1)).toMatchObject({ hairLength: 'short', hairVolume: 'medium' })
  expect(makeGuesses([], hair(cap(88)), 1).hairLength).toBe('medium')
  expect(makeGuesses([], hair(cap(99)), 1).hairLength).toBe('long')
  expect(makeGuesses([], hair(cap(55, 16, 26)), 1).hairVolume).toBe('fine')
  expect(makeGuesses([], hair(cap(55, 40, 2)), 1).hairVolume).toBe('thick')
})

test('guesses appear only above their confidence floor', () => {
  const tZone = face({ forehead: glint, nose: glint })
  const all = face({ forehead: glint, nose: glint, 'left-cheek': glint, 'right-cheek': glint })
  expect(makeGuesses(readSignals(tZone, null, 1), null, 1)).toEqual({ skinType: 'combination' })
  expect(makeGuesses(readSignals(all, null, 1), null, 1)).toEqual({ skinType: 'oily' })
  expect(makeGuesses(readSignals(all, null, 0.3), hair(cap(55), 0.9), 0.3)).toEqual({})
  expect(makeGuesses([], hair(cap(55), 0.9), 1).hairTexture).toBe('straight')
  expect(makeGuesses([], hair(cap(55), 0.9), 0.6).hairTexture).toBeUndefined()
})

test('a reading with nothing to look at still carries all eight signals and no guesses', () => {
  const result = read([198, 144, 120], fill([200, 200, 200]))
  if (result.kind !== 'ok') throw new Error(result.reason)
  expect(result.reading.signals).toHaveLength(8)
  expect(result.reading.guesses).toEqual({})
})
