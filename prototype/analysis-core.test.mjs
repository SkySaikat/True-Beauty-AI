import assert from 'node:assert/strict';
import { srgbToLab, correctRgb, estimateWhite, classifyUndertone, classifyFaceShape,
  classifyContrast, buildReading } from './analysis-core.js';

const test = (name, fn) => { fn(); console.log('ok -', name); };
const near = (got, want) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 0.1, `${got} != ${want}`));

test('sRGB to Lab matches reference values', () => {
  near(srgbToLab([255, 255, 255]), [100, 0, 0]);
  near(srgbToLab([0, 0, 0]), [0, 0, 0]);
  near(srgbToLab([255, 0, 0]), [53.24, 80.09, 67.2]);
  near(srgbToLab([119, 119, 119]), [50.03, 0, 0]);
});

test('warm cast is removed: same undertone after correction', () => {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const enc = (l) => Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055));
  const cast = (rgb) => rgb.map((c, i) => enc(Math.min(1, lin(c) * [1.15, 1, 0.7][i])));
  const skin = [198, 144, 134], sclera = [200, 200, 200];
  const truth = classifyUndertone(srgbToLab(skin));
  assert.notEqual(classifyUndertone(srgbToLab(cast(skin))), truth, 'cast must be strong enough to mislead');
  const white = estimateWhite(Array(40).fill(cast(sclera)));
  assert.equal(classifyUndertone(srgbToLab(correctRgb(cast(skin), white))), truth);
});

test('ratio sets classify to the expected face shapes', () => {
  const cases = { oval: [1.17, 0.81, 0.78], round: [1.05, 0.81, 0.79], square: [1.12, 0.84, 0.87],
    heart: [1.18, 0.87, 0.72], diamond: [1.18, 0.74, 0.72], oblong: [1.36, 0.81, 0.79] };
  for (const [want, [lengthToWidth, foreheadToCheek, jawToCheek]] of Object.entries(cases)) {
    const got = classifyFaceShape({ lengthToWidth, foreheadToCheek, jawToCheek });
    assert.equal(got.label, want);
    assert.ok(got.confidence >= 0 && got.confidence <= 1);
  }
});

test('golden skin is warm, rosy skin is cool', () => {
  assert.equal(classifyUndertone([65, 12, 24]), 'warm');
  assert.equal(classifyUndertone([68, 18, 11]), 'cool');
});

test('contrast is high for dark hair on light skin, low when close', () => {
  assert.equal(classifyContrast(75, 15, 25), 'high');
  assert.equal(classifyContrast(40, 25, 28), 'low');
});

test('deep skin in good light is not rejected as too dark; a dark photo is', () => {
  const points = Object.fromEntries([10, 152, 234, 454, 54, 284, 172, 397].map((i) => [i, { x: i % 97, y: i % 89 }]));
  const fill = (rgb) => Array(40).fill(rgb);
  const read = (skin, sclera) => buildReading({ points, imageP95: 200,
    samples: { skin: fill(skin), sclera: fill(sclera), hair: [], eyes: fill([40, 25, 20]) } });
  const ok = read([80, 52, 40], [190, 185, 180]);
  assert.equal(ok.quality.ok, true);
  assert.equal(ok.skin.depth, 'deep');
  assert.equal(ok.hair, null);
  const dark = read([30, 20, 16], [45, 42, 40]);
  assert.equal(dark.quality.ok, false);
  assert.equal(dark.season, null);
});
