import { describe, expect, it } from 'vitest'
import { dayKey, eyeTransform, EYES, withPhoto, type Entry } from '../src/lib/diary'

const apply = ([a, b, c, d, e, f]: number[], p: { x: number; y: number }) => ({ x: a! * p.x + c! * p.y + e!, y: b! * p.x + d! * p.y + f! })

describe('eyeTransform', () => {
  it('lands tilted eyes, level, on the two targets', () => {
    const eyes = [{ x: 100, y: 300 }, { x: 180, y: 360 }] as const
    const t = eyeTransform(...eyes)
    eyes.forEach((eye, i) => {
      const at = apply(t, eye)
      expect(at.x).toBeCloseTo(EYES[i]!.x, 6)
      expect(at.y).toBeCloseTo(EYES[i]!.y, 6)
    })
  })

  it('turns and scales without skewing or mirroring', () => {
    const [a, b, c, d] = eyeTransform({ x: 100, y: 300 }, { x: 180, y: 360 })
    expect(d).toBeCloseTo(a, 9)
    expect(c).toBeCloseTo(-b, 9)
    expect(a * d - b * c).toBeGreaterThan(0)
  })
})

describe('the diary list', () => {
  const entry = (day: string, image = day): Entry => ({ day, image })

  it('keeps one photo per day, oldest first', () => {
    const list = withPhoto(withPhoto([entry('2027-01-05')], entry('2027-01-01')), entry('2027-01-05', 'new'))
    expect(list).toEqual([entry('2027-01-01'), entry('2027-01-05', 'new')])
  })

  it('caps at the first photo plus the latest 24', () => {
    let list: Entry[] = []
    for (let i = 1; i <= 31; i++) list = withPhoto(list, entry(dayKey(new Date(2027, 0, i))))
    expect(list).toHaveLength(25)
    expect(list[0]!.day).toBe('2027-01-01')
    expect(list[1]!.day).toBe('2027-01-08')
  })
})
