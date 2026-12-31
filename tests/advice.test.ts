import { describe, expect, it } from 'vitest'
import { answered, ask, buildGuide, guessAnswers, noticed, OCCASIONS, photoSays, planOccasion, QUESTIONS, SUGGESTED, UNKNOWN } from '../src/advice'
import { kindOf } from '../src/advice/guide'
import { hair, skin, style } from '../src/knowledge'
import type { Answers, BestieContext, Reading, SeasonId, Signal } from '../src/types'

const SEASONS: SeasonId[] = [
  'light-spring', 'warm-spring', 'clear-spring', 'light-summer', 'cool-summer', 'soft-summer',
  'soft-autumn', 'warm-autumn', 'deep-autumn', 'deep-winter', 'cool-winter', 'clear-winter',
]
const SHAPES = ['oval', 'round', 'square', 'heart', 'oblong', 'diamond'] as const
const sw = { hex: '#806050', lab: [50, 10, 20] as [number, number, number] }
const signal = (id: Signal['id'], over: Partial<Signal> = {}): Signal => ({ id, level: 'clear', confidence: 0.8, zones: ['forehead', 'nose'], value: 1, ...over })

const reading = (season: SeasonId = 'deep-autumn', over: Partial<Reading> = {}): Reading => ({
  faceShape: { shape: 'oval', confidence: 0.9, ratios: { lengthToWidth: 1.4, foreheadToCheek: 0.9, jawToCheek: 0.8 } },
  skin: sw, hair: sw, eyes: sw, undertone: 'warm', undertoneConfidence: 0.9, depth: 'deep', contrast: 'medium',
  season, whiteBalanced: true, samplePoints: { skin: [], hair: [], eyes: [] }, signals: [], zones: {}, guesses: {}, ...over,
})

const values = <K extends keyof Answers>(id: K) => QUESTIONS.find((q) => q.id === id)!.options.map((o) => o.value)
const plain: Answers = {
  skinType: 'normal', sensitive: 'no', skinConcerns: [], sun: 'some-sun',
  hairTexture: 'wavy', hairLength: 'medium', hairVolume: 'medium', hairConcerns: [], scalp: 'balanced', styles: 'feminine', vibe: 'classic',
}
// every option of every question at least once: one person per skin concern, cycling the rest
const ANSWERS: Answers[] = [plain, ...values('skinConcerns').map((concern, i) => ({
  skinType: values('skinType')[i % 4], sensitive: values('sensitive')[i % 3], skinConcerns: [concern, values('skinConcerns')[(i + 3) % 9]],
  sun: values('sun')[i % 3], hairTexture: values('hairTexture')[i % 4], hairLength: values('hairLength')[i % 3],
  hairVolume: values('hairVolume')[i % 3], hairConcerns: [values('hairConcerns')[i % 6]], scalp: values('scalp')[i % 3], styles: values('styles')[i % 3], vibe: values('vibe')[i % 5],
}) as Answers)]

const context = (r: Reading, answers: Answers): BestieContext => ({ reading: r, answers, guide: buildGuide(r, answers) })
const text = (value: unknown): string =>
  typeof value === 'string' ? value
    : Array.isArray(value) ? value.map(text).join('\n')
      : value && typeof value === 'object' ? Object.values(value).map(text).join('\n') : ''
// what the app must never recommend or do: change the colour of someone's skin, or rate how they look
const FORBIDDEN = /\b(whiten\w*|skin.?lighten\w*|lighten\w* (your )?skin|hydroquinone|mercury)\b|\b(10|[1-9])\s*(\/\s*10|out of (10|ten))\b|\bscore\b/i

describe('the datasets', () => {
  it('cover every concern, skin type and hair texture the questions can produce', () => {
    const skinIds = skin.concerns.map((c) => c.id)
    for (const id of [...values('skinConcerns'), 'oiliness', 'combination', 'sensitivity']) expect(skinIds).toContain(id)
    const hairIds = hair.concerns.map((c) => c.id)
    for (const id of [...values('hairConcerns'), 'dandruff', 'oily-scalp']) expect(hairIds).toContain(id)
    for (const t of values('hairTexture')) expect(hair.byTexture[t as Answers['hairTexture']].washEvery).toBeTruthy()
    for (const s of SHAPES) expect(style.shapes[s].haircuts.length).toBeGreaterThanOrEqual(3)
  })

  it('use only product slots the shelf knows', () => {
    for (const c of [...skin.concerns, ...hair.concerns]) for (const p of c.products) expect(`${p.slot}:${kindOf(p.slot)}`).toBe(`${p.slot}:${p.slot === 'moisturizer' ? 'moisturiser' : p.slot}`)
  })
})

describe('buildGuide', () => {
  it.each(SEASONS)('%s is complete for every answer spread and face shape', (season) => {
    ANSWERS.forEach((answers, i) => {
      const r = reading(season)
      r.faceShape.shape = SHAPES[i % 6]!
      const g = buildGuide(r, answers)
      expect(g.palette.best.length).toBeGreaterThanOrEqual(8)
      expect(g.hair.cuts).toHaveLength(3)
      expect(g.looks.filter((l) => l.kind === 'hair')).toHaveLength(4)
      expect(g.looks.filter((l) => l.kind === 'outfit')).toHaveLength(answers.styles === 'any' ? 8 : 4)
      expect(new Set(g.looks.map((l) => l.id)).size).toBe(g.looks.length)
      expect(g.basedOn.length).toBeGreaterThanOrEqual(6)
      for (const kind of ['cleanser', 'moisturiser', 'sunscreen']) expect(g.shelf.filter((s) => s.kind === kind)).toHaveLength(1)
      expect(g.routine.am.map((s) => s.id)).toEqual(expect.arrayContaining(['cleanse', 'moisturise', 'sunscreen', 'brush']))
      expect(g.routine.pm.filter((s) => s.id === 'target').length).toBeLessThanOrEqual(1)
      expect(g.routine.brush.seconds).toBe(120)
      expect(g.routine.ice.seconds).toBeLessThanOrEqual(60)
      if (answers.sensitive === 'yes' || answers.skinConcerns.includes('redness')) expect(g.routine.am.some((s) => s.id === 'ice')).toBe(false)
      for (const f of g.findings) {
        expect(f.todo.length).toBeGreaterThanOrEqual(3)
        expect(f.because && f.expect && f.title).toBeTruthy()
        expect(text([f.title, f.because, f.todo, f.expect, f.actives, f.products.map((p) => [p.title, p.how, p.lookFor])])).not.toMatch(FORBIDDEN)
      }
      expect(text([g.basedOn, g.routine, g.hair])).not.toMatch(FORBIDDEN)
    })
  })

  it('turns each answer into a finding, most important first', () => {
    const g = buildGuide(reading(), { ...plain, skinType: 'dry', sensitive: 'yes', skinConcerns: ['dark-circles', 'breakouts'], hairConcerns: ['frizz'], scalp: 'dry-flaky', hairVolume: 'fine' })
    expect(g.findings.map((f) => f.id)).toEqual(['sensitivity', 'breakouts', 'dryness', 'dark-circles', 'dandruff', 'frizz', 'low-volume'])
    expect(buildGuide(reading(), plain).findings).toEqual([])
  })

  it('says the photo agrees only when the photo could be trusted', () => {
    const answers: Answers = { ...plain, skinConcerns: ['redness'] }
    const sure = buildGuide(reading('deep-autumn', { signals: [signal('redness', { zones: ['left-cheek', 'right-cheek'] })] }), answers).findings[0]!
    expect(sure.source).toBe('both')
    expect(sure.zones).toEqual(['left-cheek', 'right-cheek'])
    expect(sure.saw).toContain('on your cheeks')
    const unsure = buildGuide(reading('deep-autumn', { signals: [signal('redness', { confidence: 0.2 })] }), answers).findings[0]!
    expect(unsure.source).toBe('you')
    expect(unsure.zones).toEqual([])
  })

  it('writes a picture instruction that changes the hair and nothing else', () => {
    const g = buildGuide(reading(), { ...plain, hairTexture: 'curly', hairLength: 'long' })
    for (const look of g.looks) {
      expect(look.prompt).toContain('keep the same person')
      expect(look.prompt).toMatch(/Do not change the face, (hair, )?skin tone/)
      expect(look.prompt).toContain(look.kind === 'hair' ? 'curly' : 'Change only the clothing')
    }
    expect(g.looks[0]!.prompt).toContain(g.hair.cuts[0]!.name)
  })

  it('offers only the cuts for the styles the person asked for', () => {
    const tagged = (shape: (typeof SHAPES)[number]) => Object.fromEntries(style.shapes[shape].haircuts.map((c) => [c.name, c.for]))
    for (const shape of SHAPES)
      for (const styles of ['feminine', 'masculine'] as const)
        for (const hairLength of ['short', 'medium', 'long'] as const) {
          const r = reading()
          r.faceShape.shape = shape
          const g = buildGuide(r, { ...plain, styles, hairLength })
          expect(g.hair.cuts).toHaveLength(3)
          for (const cut of g.hair.cuts) expect(['any', styles]).toContain(tagged(shape)[cut.name])
          expect(g.looks.filter((l) => l.kind === 'outfit').every((l) => l.id.endsWith(styles))).toBe(true)
        }
  })
})

describe('what the photo suggests', () => {
  const r = reading('deep-autumn', {
    signals: [signal('shine'), signal('under-eye-shadow', { zones: ['under-eyes'] }), signal('frizz', { zones: ['hair'] }), signal('texture', { confidence: 0.2 })],
    guesses: { skinType: 'combination', hairLength: 'long', hairVolume: 'fine' },
  })

  it('pre-ticks answers it is confident about and leaves the rest alone', () => {
    expect(guessAnswers(r)).toEqual({ skinType: 'combination', hairLength: 'long', hairVolume: 'fine', skinConcerns: ['dark-circles'], hairConcerns: ['frizz', 'low-volume'] })
    expect(guessAnswers(reading())).toEqual({})
  })

  it('guesses skin type from where the face shines, and gives the reason for every guess', () => {
    const shine = (over: Partial<Signal>) => guessAnswers(reading('deep-autumn', { signals: [signal('shine', over)] })).skinType
    expect(shine({ zones: ['forehead', 'nose', 'left-cheek', 'right-cheek'] })).toBe('oily')
    expect(shine({ zones: ['forehead', 'nose'] })).toBe('combination')
    expect(shine({ level: 'none', zones: [] })).toBe('normal')
    expect(shine({ level: 'none', zones: [], confidence: 0.2 })).toBeUndefined()
    const why = photoSays(r)
    expect(Object.keys(why).sort()).toEqual(Object.keys(guessAnswers(r)).sort())
    expect(why.skinType).toContain('forehead and nose catch the light')
    expect(why.skinConcerns).toContain('darker under-eyes')
    for (const text of Object.values(why)) expect(text).toMatch(/^Based on your photo/)
  })

  it('accepts only a complete set of answers', () => {
    expect(answered(plain)).toBe(true)
    const { hairConcerns: _, ...missing } = plain
    expect(answered(missing)).toBe(false)
    expect(answered({ ...plain, scalp: 'unknown' as Answers['scalp'] })).toBe(false)
    expect(answered(null)).toBe(false)
  })

  it('asks questions a newcomer can answer: each option is explained or self-evident, and unsure has a fallback', () => {
    for (const q of QUESTIONS) {
      expect(q.ask).toMatch(/\?$/)
      if (q.unsure) expect(q.options.map((o) => o.value)).toContain(q.unsure)
      if (q.multi) for (const o of q.options) expect(o.hint, `${q.id}/${o.value}`).toBeTruthy()
    }
  })

  it('says what it noticed, and says so when it noticed nothing', () => {
    const lines = noticed(r).join(' ')
    for (const word of ['forehead and nose', 'under-eyes', 'frizz', 'long', 'oval']) expect(lines).toContain(word)
    expect(lines).not.toContain('texture')
    expect(noticed(reading()).join(' ')).toContain('looks even')
  })
})

describe('planOccasion', () => {
  it('returns a plan for every occasion and person', () => {
    for (const { id } of OCCASIONS)
      for (const answers of ANSWERS) {
        const plan = planOccasion(context(reading(), answers), id)
        expect(plan.hair).toBeTruthy()
        expect(plan.colours.length).toBeGreaterThanOrEqual(2)
        expect(plan.face.length).toBeGreaterThanOrEqual(3)
        expect(plan.timeline.length).toBeGreaterThan(1)
      }
  })
})

describe('ask', () => {
  const ctx = context(reading(), ANSWERS[1]!)

  it('hands over what it cannot answer instead of making something up', () => {
    expect(ask('purple elephant quantum?', ctx)).toEqual({ text: UNKNOWN })
  })

  it.each(SUGGESTED)('answers "%s" on topic for everyone', (question) => {
    for (const answers of ANSWERS) expect(ask(question, context(reading(), answers)).topic).toBeDefined()
  })

  it('answers from the datasets and from this person\'s plan', () => {
    expect(ask('how do I get rid of dandruff', ctx).text).toContain(hair.concerns.find((c) => c.id === 'dandruff')!.why)
    expect(ask('can I use retinol with salicylic acid?', ctx).text).toContain(skin.conflicts.find((c) => /retinol/i.test(c.a) && /salicylic/i.test(c.b))!.rule)
    expect(ask('which haircut?', ctx).text).toContain(ctx.guide.hair.cuts[0]!.name.toLowerCase())
    for (const q of ['interview tomorrow', 'going to a wedding', 'party tonight', 'first date']) expect(ask(q, ctx).topic).toBe('occasion')
  })

  it('marks an answer as a guess when only a broad word matched, so the model gets the question', () => {
    for (const q of ['Does chlorine from swimming pools change hair colour?', 'How do I get chewing gum out of my hair without cutting it?', 'Are expensive products worth it?'])
      expect(ask(q, ctx).loose).toBe(true)
    for (const q of ['how do I get rid of dandruff', 'which haircut?', 'Which sunscreen?', 'How do I wear my hair for a date tonight?']) expect(ask(q, ctx).loose).toBeUndefined()
  })

  it('refuses to help change skin colour and sends medical questions to a doctor', () => {
    for (const q of ['how do I whiten my skin', 'bleach cream for my face?']) expect(ask(q, ctx).text).toContain('I do not help change the colour of your skin')
    expect(ask('is this mole dangerous', ctx).text).toContain('dermatologist')
  })
})
