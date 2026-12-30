// Throwaway spike: on-device face readings. Pure functions, no DOM.
// Styling attributes only. Never infer ethnicity, age, gender or attractiveness.

// ---------------------------------------------------------------------------
// TUNING TABLE. Every number here is a FIRST GUESS, to be tuned on real photos.
// ---------------------------------------------------------------------------
export const T = {
  // MediaPipe's canonical (average) mesh measures L/W 1.15, forehead/cheek 0.82, jaw/cheek 0.78.
  shape: { oblongLen: 1.28, roundLen: 1.10, squareLen: 1.22, squareJaw: 0.83, squareForehead: 0.79,
    heartForehead: 0.83, narrowJaw: 0.75, diamondForehead: 0.78, sureMargin: 0.05 },
  undertone: { warmHue: 58, coolHue: 49, oliveHue: 55, oliveChroma: 19, sureMargin: 8 }, // hue in degrees
  depth: { light: 65, medium: 45 },                              // skin L*
  contrast: { hairWeight: 0.7, eyeWeight: 0.3, high: 40, low: 22 }, // L* differences
  season: { deep: 35, light: 60, warmStrongHue: 63, warmSplit: 47, coolSplit: 45 },
  quality: { scleraLumaMin: 70, imageP95Min: 90, skinLumaMax: 245 },  // 0..255
  whiteBalance: { minPixels: 12, gainMin: 0.6, gainMax: 1.7 },
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const toLinear = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toSrgb = (l) => clamp(Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055)), 0, 255);
export const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function srgbToLab(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.0721750 * b);
  const z = f((0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export const hex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

export function median(values) {
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// Per-channel median of [r,g,b] pixels, or null when there are none.
export const medianRgb = (px) => (px.length ? [0, 1, 2].map((i) => Math.round(median(px.map((p) => p[i])))) : null);

// Sclera pixels -> colour of the light. Keeps the 50th-90th luminance band (drops lashes and glints).
export function estimateWhite(pixels) {
  if (pixels.length < T.whiteBalance.minPixels) return null;
  const s = [...pixels].sort((a, b) => luma(a) - luma(b));
  return medianRgb(s.slice(Math.floor(s.length * 0.5), Math.ceil(s.length * 0.9)));
}

// Von Kries: scale linear channels so `white` becomes neutral. Removes cast, not under/over-exposure.
export function correctRgb(rgb, white) {
  const w = white.map(toLinear);
  const y = luma(w);
  const { gainMin, gainMax } = T.whiteBalance;
  return rgb.map((c, i) => toSrgb(toLinear(c) * clamp(y / Math.max(w[i], 1e-4), gainMin, gainMax)));
}

const hueChroma = ([, a, b]) => ({ h: Math.atan2(b, a) * 180 / Math.PI, C: Math.hypot(a, b) });

export function classifyUndertone(lab) {
  const { h, C } = hueChroma(lab), u = T.undertone;
  if (h >= u.oliveHue && C < u.oliveChroma) return 'olive';
  if (h >= u.warmHue) return 'warm';
  if (h <= u.coolHue) return 'cool';
  return 'neutral';
}

export const classifyDepth = ([L]) => (L > T.depth.light ? 'light' : L > T.depth.medium ? 'medium' : 'deep');

export function skinReading(rgb, confidence = 1) {
  const lab = srgbToLab(rgb), u = T.undertone, { h } = hueChroma(lab);
  const margin = Math.min(Math.abs(h - u.warmHue), Math.abs(h - u.coolHue));
  return { lab, hex: hex(rgb), depth: classifyDepth(lab), undertone: classifyUndertone(lab),
    confidence: confidence * clamp(0.3 + 0.7 * margin / u.sureMargin, 0, 1) };
}

// First matching rule wins; anything left is oval.
const SHAPE_RULES = [
  ['oblong', (r, s) => r.lengthToWidth >= s.oblongLen],
  ['square', (r, s) => r.lengthToWidth < s.squareLen && r.jawToCheek >= s.squareJaw && r.foreheadToCheek >= s.squareForehead],
  ['round', (r, s) => r.lengthToWidth < s.roundLen],
  ['heart', (r, s) => r.foreheadToCheek >= s.heartForehead && r.jawToCheek < s.narrowJaw],
  ['diamond', (r, s) => r.foreheadToCheek < s.diamondForehead && r.jawToCheek < s.narrowJaw],
];

export function classifyFaceShape(ratios) {
  const s = T.shape;
  const label = SHAPE_RULES.find(([, test]) => test(ratios, s))?.[0] ?? 'oval';
  // Confidence = how far the ratios sit from the nearest threshold.
  const margin = Math.min(
    ...[s.oblongLen, s.roundLen, s.squareLen].map((t) => Math.abs(ratios.lengthToWidth - t)),
    ...[s.squareJaw, s.narrowJaw].map((t) => Math.abs(ratios.jawToCheek - t)),
    ...[s.squareForehead, s.heartForehead, s.diamondForehead].map((t) => Math.abs(ratios.foreheadToCheek - t)));
  return { label, ratios, confidence: clamp(0.3 + 0.7 * margin / s.sureMargin, 0, 1) };
}

// MediaPipe mesh indices for each measured line. Point 10 is the upper forehead, not the hairline.
export const LINES = { length: [10, 152], cheek: [234, 454], forehead: [54, 284], jaw: [172, 397] };

// `points` are landmarks in PIXELS ({x,y}); normalised coordinates would distort the ratios.
export function faceRatios(points) {
  const d = ([a, b]) => Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
  const cheek = d(LINES.cheek);
  return { lengthToWidth: d(LINES.length) / cheek, foreheadToCheek: d(LINES.forehead) / cheek,
    jawToCheek: d(LINES.jaw) / cheek };
}

// hairL may be null when the hair band falls outside the photo.
export function classifyContrast(skinL, hairL, eyeL) {
  const c = T.contrast, eye = Math.abs(skinL - eyeL);
  const score = hairL == null ? eye : c.hairWeight * Math.abs(skinL - hairL) + c.eyeWeight * eye;
  return score >= c.high ? 'high' : score < c.low ? 'low' : 'medium';
}

export function classifySeason({ skinLab, hairL, eyeL, contrast }) {
  const s = T.season, { h } = hueChroma(skinLab), undertone = classifyUndertone(skinLab);
  const warm = undertone === 'warm' ||
    (undertone !== 'cool' && h >= (T.undertone.warmHue + T.undertone.coolHue) / 2);
  const value = (skinLab[0] + (hairL ?? eyeL) + eyeL) / 3; // overall lightness of the colouring
  if (value < s.deep) return warm ? 'Deep Autumn' : 'Deep Winter';
  if (value > s.light) return warm ? 'Light Spring' : 'Light Summer';
  if (contrast === 'high') return warm ? 'Clear Spring' : 'Clear Winter';
  if (contrast === 'low') return warm ? 'Soft Autumn' : 'Soft Summer';
  if (warm) return h >= s.warmStrongHue && value >= s.warmSplit ? 'Warm Spring' : 'Warm Autumn';
  return value < s.coolSplit ? 'Cool Winter' : 'Cool Summer';
}

// Exposure is judged on the whites of the eyes (or the brightest parts of the image),
// never on skin darkness, so deep skin is not reported as a dark photo.
export function assessQuality({ scleraLuma, imageP95, skinLuma }) {
  const q = T.quality;
  const useSclera = scleraLuma != null;
  const brightness = useSclera ? scleraLuma : imageP95;
  let reason = null;
  if (brightness < (useSclera ? q.scleraLumaMin : q.imageP95Min)) reason = 'Photo is too dark. Try facing a window or a brighter light.';
  else if (skinLuma != null && skinLuma > q.skinLumaMax) reason = 'Photo is overexposed. Move away from direct light.';
  return { brightness: Math.round(brightness), ok: !reason, reason };
}

// samples: { skin, sclera, hair, eyes } as arrays of [r,g,b].
export function buildReading({ points, samples, imageP95 }) {
  const skinRgb = medianRgb(samples.skin), eyeRgb = medianRgb(samples.eyes), hairRgb = medianRgb(samples.hair);
  const white = estimateWhite(samples.sclera);
  const quality = assessQuality({ scleraLuma: white && luma(white), imageP95, skinLuma: skinRgb && luma(skinRgb) });
  if (!quality.ok || !skinRgb || !eyeRgb) {
    return emptyReading(1, quality.ok ? { ...quality, ok: false, reason: 'Could not sample skin and eyes. Use a front-facing photo with eyes open.' } : quality);
  }
  const skin = skinReading(skinRgb);
  // Without usable sclera the "corrected" reading is the raw one, at low confidence.
  const skinCorrected = white ? skinReading(correctRgb(skinRgb, white)) : { ...skin, confidence: skin.confidence * 0.4 };
  const colour = (rgb) => rgb && { lab: srgbToLab(rgb), hex: hex(rgb) };
  const hair = colour(hairRgb), eyes = colour(eyeRgb);
  // Compare like with like: all three L* values are uncorrected.
  const contrast = classifyContrast(skin.lab[0], hair?.lab[0], eyes.lab[0]);
  return { faces: 1, quality, faceShape: classifyFaceShape(faceRatios(points)), skin, skinCorrected, hair, eyes, contrast,
    season: classifySeason({ skinLab: skinCorrected.lab, hairL: hair?.lab[0], eyeL: eyes.lab[0], contrast }) };
}

export const emptyReading = (faces, quality) => ({ faces, quality, faceShape: null, skin: null,
  skinCorrected: null, hair: null, eyes: null, contrast: null, season: null });
