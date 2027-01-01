import { expect, test } from 'vitest'
import { srgbToLab, type Rgb } from '../src/analysis/core'
import { canShow, readLayers, recolour } from '../src/lib/recolour'

// a strip of photo: left half hair (greys from dark to light down the rows), right half skin
const W = 64, H = 64
const hairGrey = (y: number) => 60 + y
function photo() {
  const px = new Uint8ClampedArray(W * H * 4)
  const hair = new Float32Array(W * H), skin = new Float32Array(W * H), clothes = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const left = i % W < W / 2, g = hairGrey(Math.floor(i / W))
    px.set(left ? [g, g, g, 255] : [190, 140, 115, 255], i * 4)
    hair[i] = left ? 1 : 0
    skin[i] = left ? 0 : 1
  }
  return { px, parts: { width: W, height: H, hair, skin, clothes } }
}
const at = (px: Uint8ClampedArray, x: number, y: number) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)] as Rgb
const paint = (hex: string) => {
  const { px, parts } = photo(), layer = readLayers(px, parts).hair!
  recolour(px, 'hair', layer, hex)
  return { px, layer }
}

test('skin and everything else outside the mask is left exactly as it was', () => {
  const before = photo().px, { px } = paint('#7E3320')
  for (let y = 0; y < H; y++) for (let x = W / 2; x < W; x++) expect(at(px, x, y)).toEqual(at(before, x, y))
})

test('hair at its usual depth takes the chosen colour', () => {
  for (const [hex, want] of [['#7E3320', [126, 51, 32]], ['#1B4D3E', [27, 77, 62]]] as const) {
    const { px } = paint(hex)
    // 80% of the strands are darker than this row
    at(px, 5, Math.floor(H * 0.8)).forEach((v, c) => expect(Math.abs(v - want[c]!)).toBeLessThan(6))
  }
})

test('light and dark keep their order, lighter or darker', () => {
  for (const hex of ['#14141C', '#7E3320', '#B7A184']) {
    const { px } = paint(hex)
    const L = Array.from({ length: H }, (_, y) => srgbToLab(at(px, 5, y))[0])
    L.slice(1).forEach((l, i) => expect(l).toBeGreaterThanOrEqual(L[i]! - 0.3)) // rounding to whole bytes
    expect(L[H - 1]! - L[0]!).toBeGreaterThan(3)
  }
})

test('a colour far lighter than the hair is not offered, and neither is a part that is not there', () => {
  const { px, parts } = photo(), { hair, clothes } = readLayers(px, parts)
  expect(canShow('hair', hair!, '#F5E6C0')).toBe(false)
  expect(canShow('hair', hair!, '#3B241A')).toBe(true)
  expect(clothes).toBeNull()
})
