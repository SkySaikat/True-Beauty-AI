import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildGuide } from '../src/advice/guide'
import clashData from '../src/knowledge/clashes.json'
import { skin } from '../src/knowledge'
import { clashes, clearRoutine, loadLog, saveLog, streak, ticked, toggle, type Log } from '../src/lib/routine'
import type { Answers, Reading, Step } from '../src/types'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
})
beforeEach(() => store.clear())

const step = (id: string): Step => ({ id, title: id, product: id, why: '' })
const routine = { am: [step('a'), step('ice'), step('b')], pm: [step('a'), step('c')], weekly: [step('w')] }
const at = (month: number, day: number, hour = 12, min = 0) => new Date(2027, month - 1, day, hour, min)
const night = (log: Log, now: Date) => ['a', 'c'].reduce((l, id) => toggle(l, routine, 'pm', id, now), log)
const nights = (...days: number[]) => days.reduce((l, d) => night(l, at(3, d)), loadLog())

describe('ticks', () => {
  it('survive a reload and reset on the next local day', () => {
    saveLog(toggle(loadLog(), routine, 'am', 'a', at(3, 1, 23, 59)))
    expect(ticked(loadLog(), 'am', at(3, 1, 23, 59))).toEqual(['a'])
    expect(ticked(loadLog(), 'am', at(3, 2, 0, 0))).toEqual([])
  })
  it('untick', () => {
    const on = toggle(loadLog(), routine, 'am', 'a', at(3, 1))
    expect(ticked(toggle(on, routine, 'am', 'a', at(3, 1)), 'am', at(3, 1))).toEqual([])
  })
  it('keep weekly steps until Monday', () => {
    const log = toggle(loadLog(), routine, 'weekly', 'w', at(3, 1)) // a Monday
    expect(ticked(log, 'weekly', at(3, 7, 23))).toEqual(['w'])
    expect(ticked(log, 'weekly', at(3, 8, 0))).toEqual([])
  })
})

describe('streak', () => {
  it('starts at nothing', () => expect(streak(loadLog(), at(3, 1))).toBe(0))
  it('counts a whole morning without the optional ice, not a part of one', () => {
    const half = toggle(loadLog(), routine, 'am', 'a', at(3, 1))
    expect(streak(half, at(3, 1))).toBe(0)
    expect(streak(toggle(half, routine, 'am', 'b', at(3, 1)), at(3, 1))).toBe(1)
  })
  it('drops the day again when unticked', () => expect(streak(toggle(nights(1), routine, 'pm', 'c', at(3, 1)), at(3, 1))).toBe(0))
  it('holds while today is still going', () => expect(streak(nights(1, 2), at(3, 3, 0, 1))).toBe(2))
  it('forgives one missed day', () => {
    expect(streak(nights(1, 3), at(3, 3))).toBe(2)
    expect(streak(nights(1), at(3, 3))).toBe(1)
  })
  it('ends after two missed days', () => {
    expect(streak(nights(1), at(3, 4))).toBe(0)
    expect(streak(nights(1, 4), at(3, 4))).toBe(1)
  })
  it('crosses a month and a clock change', () => {
    const days = [at(2, 28), at(3, 1), ...Array.from({ length: 31 }, (_, i) => at(3, i + 2))]
    expect(streak(days.reduce(night, loadLog()), at(4, 1))).toBe(33)
  })
})

describe('storage', () => {
  it.each(['{', 'null', '7', '"x"', '{"days":7,"week":null}', '{"days":{"2027-03-01":null},"week":{"ids":5}}'])('survives %s', (raw) => {
    store.set('true-beauty-routine', raw)
    expect(streak(loadLog(), at(3, 1))).toBe(0)
    expect(ticked(loadLog(), 'weekly', at(3, 1))).toEqual([])
  })
  it('survives blocked storage', () => {
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(() => saveLog(loadLog())).not.toThrow()
    spy.mockRestore()
  })
  it('is emptied by clearRoutine', () => {
    saveLog(nights(1))
    clearRoutine()
    expect(store.size).toBe(0)
  })
})

describe('clashes', () => {
  const reading = { faceShape: { shape: 'oval' }, signals: [], season: 'soft-autumn', undertone: 'warm', contrast: 'medium' } as unknown as Reading
  const plan = (skinConcerns: Answers['skinConcerns']) =>
    buildGuide(reading, { skinType: 'normal', sensitive: 'no', skinConcerns, sun: 'some-sun', hairTexture: 'wavy', hairLength: 'medium', hairVolume: 'medium', hairConcerns: [], scalp: 'balanced', styles: 'any', vibe: 'classic' }).routine

  it('warns when a retinoid night meets the weekly acid', () => expect(clashes(plan(['fine-lines', 'dullness']))).toEqual([clashData.rules.retinoid.weekly]))
  it('warns about the acid cleanser beside a retinoid', () => expect(clashes(plan(['blackheads-pores']))).toEqual([clashData.rules.retinoid.wash]))
  it('says nothing when nothing meets', () => {
    expect(clashes(plan([]))).toEqual([])
    expect(clashes(plan(['dullness']))).toEqual([])
    expect(clashes(plan(['fine-lines']))).toEqual([])
  })
  it('knows every retinoid, acid and benzoyl peroxide product in the dataset', () => {
    const known = Object.values(clashData.kinds).flat()
    const strong = skin.concerns
      .flatMap((c) => c.products)
      .filter((p) => ['cleanser', 'serum', 'exfoliant', 'eye', 'mask'].includes(p.slot))
      .filter((p) => /retin|adapalene|benzoyl|salicylic|glycolic|lactic|acid (exfoliant|lotion)/i.test([p.type, ...p.lookFor].join(' ')))
    expect(strong.filter((p) => !known.includes(p.type)).map((p) => p.type)).toEqual([])
  })
})

describe('what a full night is', () => {
  const plan = { am: [step('a')], pm: [step('a'), step('target')], weekly: [] }
  it('counts a rest night, when the strong product is left out', () => {
    const log = toggle(loadLog(), plan, 'pm', 'a', at(3, 1, 21))
    expect(streak(log, at(3, 1, 22))).toBe(1)
  })
  it('puts a night finished after midnight on the evening before', () => {
    const late = toggle(toggle(loadLog(), routine, 'pm', 'a', at(3, 1, 23, 58)), routine, 'pm', 'c', at(3, 2, 0, 3))
    expect(streak(late, at(3, 2, 0, 5))).toBe(1)
    expect(ticked(late, 'pm', at(3, 2, 21))).toEqual([])
  })
})
