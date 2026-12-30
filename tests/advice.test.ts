import { describe, expect, it } from 'vitest'
import { ask, buildGuide, OCCASIONS, planOccasion, QUESTIONS, scanLines, SUGGESTED } from '../src/advice'
import type { Answers, BestieContext, Reading, SeasonId } from '../src/types'

const SEASONS: SeasonId[] = [
  'light-spring', 'warm-spring', 'clear-spring', 'light-summer', 'cool-summer', 'soft-summer',
  'soft-autumn', 'warm-autumn', 'deep-autumn', 'deep-winter', 'cool-winter', 'clear-winter',
]
const SHAPES = ['oval', 'round', 'square', 'heart', 'oblong', 'diamond'] as const
const sw = { hex: '#806050', lab: [50, 10, 20] as [number, number, number] }

const reading = (season: SeasonId = 'deep-autumn', over: Partial<Reading> = {}): Reading => ({
  faceShape: { shape: 'oval', confidence: 0.9, ratios: { lengthToWidth: 1.4, foreheadToCheek: 0.9, jawToCheek: 0.8 } },
  skin: sw, hair: sw, eyes: sw, undertone: 'warm', undertoneConfidence: 0.9, depth: 'deep', contrast: 'medium',
  season, whiteBalanced: true, samplePoints: { skin: [], hair: [], eyes: [] }, ...over,
})

const values = (id: keyof Answers) => QUESTIONS.find((q) => q.id === id)!.options.map((o) => o.value)
// walks every option of every question at least once, plus every skin type against every concern
const ANSWERS: Answers[] = values('skinType').flatMap((skinType) =>
  values('concern').map((concern, i) => ({
    skinType, concern,
    hairTexture: values('hairTexture')[i % 4], hairLength: values('hairLength')[i % 3],
    vibe: values('vibe')[i % 5], sun: values('sun')[i % 3],
  }) as Answers),
)

const context = (r: Reading, answers: Answers): BestieContext => ({ reading: r, answers, guide: buildGuide(r, answers) })

// every string a person could read; `id` and `kind` are machine values
const text = (value: unknown): string =>
  typeof value === 'string' ? value
    : Array.isArray(value) ? value.map(text).join('\n')
      : value && typeof value === 'object'
        ? Object.entries(value).filter(([k]) => k !== 'kind' && k !== 'id').map(([, v]) => text(v)).join('\n')
        : ''
const FORBIDDEN = /\b(whiten|lighten|bleach|cure[sd]?\b|curing|treat|diagnos)|\b(10|[1-9])\s*(\/\s*10|out of (10|ten))\b|\bscore/i

it('asks exactly one question per answer key', () => {
  expect(QUESTIONS.map((q) => q.id).sort()).toEqual(['concern', 'hairLength', 'hairTexture', 'skinType', 'sun', 'vibe'])
})

describe('buildGuide', () => {
  it.each(SEASONS)('%s is complete for every answer spread and face shape', (season) => {
    ANSWERS.forEach((answers, i) => {
      const r = reading(season)
      r.faceShape.shape = SHAPES[i % 6]!
      const g = buildGuide(r, answers)
      const p = g.palette
      expect(p.best.length).toBeGreaterThanOrEqual(8)
      expect(p.neutrals.length).toBeGreaterThanOrEqual(4)
      expect(p.accents.length).toBeGreaterThanOrEqual(3)
      expect(p.avoid.length).toBeGreaterThanOrEqual(3)
      expect(p.lips.length).toBeGreaterThanOrEqual(3)
      expect(p.metal).toBeTruthy()
      for (const c of [...p.best, ...p.neutrals, ...p.accents, ...p.avoid, ...p.lips, p.blush, ...g.hair.colours]) {
        expect(c.hex).toMatch(/^#[0-9A-F]{6}$/)
        expect(c.name && c.wear).toBeTruthy()
      }
      expect(g.hair.cuts).toHaveLength(3)
      expect(g.hair.colours).toHaveLength(2)
      expect(g.shelf.length).toBeGreaterThanOrEqual(6)
      expect(g.shelf.length).toBeLessThanOrEqual(8)
      expect(g.routine.am.find((s) => s.id === 'sunscreen')!.product).toMatch(/broad-spectrum .* SPF (30|50)/)
      expect(g.routine.pm.filter((s) => s.id === 'target').length).toBeLessThanOrEqual(1)
      expect(g.routine.brush.seconds).toBe(120)
      expect(g.routine.ice.seconds).toBeLessThanOrEqual(60)
      if (answers.skinType === 'sensitive') {
        expect(g.routine.ice.seconds).toBe(0)
        expect(g.routine.am.some((s) => s.id === 'ice')).toBe(false)
      }
      expect(text(g)).not.toMatch(FORBIDDEN)
    })
  })
})

describe('planOccasion', () => {
  it('returns a plan for every occasion, hair texture and length', () => {
    for (const { id } of OCCASIONS)
      for (const hairTexture of values('hairTexture'))
        for (const hairLength of values('hairLength'))
          for (const skinType of ['normal', 'sensitive'] as const) {
            const plan = planOccasion(context(reading(), { ...ANSWERS[0]!, skinType, hairTexture, hairLength } as Answers), id)
            expect(plan.id).toBe(id)
            expect(plan.hair).toBeTruthy()
            expect(plan.colours.length).toBeGreaterThanOrEqual(2)
            expect(plan.colours.length).toBeLessThanOrEqual(3)
            expect(plan.face.length).toBeGreaterThanOrEqual(3)
            expect(plan.face.length).toBeLessThanOrEqual(4)
            expect(plan.timeline.length).toBeGreaterThan(1)
            expect(text(plan)).not.toMatch(FORBIDDEN)
          }
  })
})

describe('ask', () => {
  const ctx = context(reading(), ANSWERS[1]!)
  const fallback = ask('purple elephant quantum?', ctx)

  it('says so plainly when it has no rule', () => {
    expect(fallback.topic).toBeUndefined()
    expect(fallback.text).toContain('will not make one up')
  })

  it.each(SUGGESTED)('answers "%s" on topic', (question) => {
    for (const answers of ANSWERS) {
      const reply = ask(question, context(reading(), answers))
      expect(reply.topic).toBeDefined()
      expect(reply.text).not.toMatch(FORBIDDEN)
    }
  })

  it('answers each occasion and topic from this person\'s guide', () => {
    expect(ask('What lipstick for a date?', ctx).text).toContain(ctx.guide.palette.lips[2]!.name.toLowerCase())
    expect(ask('which haircut?', ctx).text).toContain(ctx.guide.hair.cuts[0]!.name.toLowerCase())
    for (const q of ['interview tomorrow', 'going to a wedding', 'party tonight', 'photo day', 'first date'])
      expect(ask(q, ctx).topic).toBe('occasion')
    for (const q of ['how do I whiten my skin', 'bleach cream?', 'cure my rash', 'how long do I brush my hair', 'my routine'])
      expect(ask(q, ctx).text).not.toMatch(FORBIDDEN)
  })
})

describe('scanLines', () => {
  it('cites the measurements', () => {
    const lines = scanLines(reading())
    expect(lines.length).toBeGreaterThanOrEqual(4)
    expect(lines.length).toBeLessThanOrEqual(6)
    for (const word of ['warm', 'deep', 'medium', 'oval', 'Deep Autumn']) expect(lines.join(' ')).toContain(word)
    expect(lines.join(' ')).not.toContain('less sure')
    expect(lines.join(' ')).not.toMatch(FORBIDDEN)
  })

  it('hedges when confidence is low and blames the light', () => {
    const r = reading('soft-summer', { undertoneConfidence: 0.3, whiteBalanced: false, hair: null })
    r.faceShape.confidence = 0.2
    const lines = scanLines(r)
    expect(lines.length).toBeLessThanOrEqual(6)
    expect(lines.filter((l) => l.includes('less sure') && l.includes('light'))).toHaveLength(2)
    expect(lines.join(' ')).not.toMatch(FORBIDDEN)
  })
})
