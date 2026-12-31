import { hair as HAIR, skin as SKIN, type Concern } from '../knowledge'
import type { BestieContext, BestieReply, OccasionId } from '../types'
import { planOccasion } from './occasions'

// What a person calls each concern. Checked in this order, so the narrower phrases come first.
const CONCERN_WORDS: [string, RegExp][] = [
  ['dandruff', /\b(dandruff|flak\w*|itchy scalp)\b/],
  ['thinning', /\b(thinning|hair ?loss|losing (my )?hair|bald\w*|shedding)\b/],
  ['breakage', /\b(breakage|split ends|damaged hair|breaking|snapping)\b/],
  ['oily-scalp', /\b(oily|greasy) (hair|scalp|roots)\b/],
  ['dry-ends', /\bdry (ends|hair)\b/],
  ['frizz', /\bfrizz\w*\b/],
  ['low-volume', /\b(volume|flat hair|limp)\b/],
  ['greys', /\bgr[ae]y(s| hairs?)?\b/],
  ['breakouts', /\b(acne|breakouts?|pimples?|zits?|spots? on my)\b/],
  ['blackheads-pores', /\b(blackheads?|pores?)\b/],
  ['dark-circles', /\b(dark circles?|under.?eyes?|eye bags)\b/],
  ['dark-spots', /\b(dark spots?|dark marks?|uneven tone|hyperpigment\w*|acne marks?)\b/],
  ['fine-lines', /\b(fine lines?|wrinkles?|anti.?age?ing)\b/],
  ['redness', /\b(redness|red (face|cheeks|skin)|flush\w*)\b/],
  ['sensitivity', /\b(sensitive|stings?|irritat\w*)\b/],
  ['dullness', /\b(dull\w*|glow)\b/],
  ['texture', /\b(texture|bumpy|rough)\b/],
  ['oiliness', /\b(oily|shiny|greasy)\b/],
  ['dryness', /\b(dry|tight|flaky)\b/],
]
const ALL: Concern[] = [...SKIN.concerns, ...HAIR.concerns]

/** What is known about the person, as plain text for the language model. No photo, no measurements. */
export function describe({ reading, answers, guide }: BestieContext): string {
  return [
    `Face shape: ${reading.faceShape.shape}. Undertone: ${reading.undertone}. Colour season: ${guide.seasonName}.`,
    `Skin type: ${answers.skinType}. Sensitive: ${answers.sensitive}. Sun: ${answers.sun}.`,
    `Hair: ${answers.hairTexture}, ${answers.hairLength}, ${answers.hairVolume}. Scalp: ${answers.scalp}. Style: ${answers.vibe}.`,
    `Concerns, most important first: ${guide.findings.map((f) => f.title).join('; ') || 'none'}.`,
    `Morning routine: ${guide.routine.am.map((s) => s.product).join(', ')}.`,
    `Night routine: ${guide.routine.pm.map((s) => s.product).join(', ')}.`,
    `Best colours: ${guide.palette.best.slice(0, 5).map((c) => c.name).join(', ')}. Suggested cuts: ${guide.hair.cuts.map((c) => c.name).join(', ')}.`,
  ].join('\n')
}

/** The local engine has no answer. The caller may pass the question to the language model instead. */
export const UNKNOWN = 'I don’t have a good answer for that one, and I won’t make one up. Ask me about your skin, your hair, or what to wear.'

export const SUGGESTED: string[] = [
  'What should I buy first?',
  'Can I use retinol with salicylic acid?',
  'How do I get rid of dandruff?',
  'Which sunscreen?',
  'How long do I ice my face?',
  'How do I wear my hair for a date tonight?',
  'How long should I brush?',
  'What colours should I wear?',
]

const OCCASION_WORDS: [OccasionId, RegExp][] = [
  ['interview', /\b(interview|job)\b/],
  ['wedding-guest', /\bwedding\b/],
  ['night-out', /\b(night out|party|club|clubbing|going out)\b/],
  ['photo-day', /\b(photo|photos|picture|pictures|photoshoot)\b/],
  ['date', /\bdate\b/],
  ['everyday', /\b(everyday|every day|today|daily look|school|office)\b/],
]

export function ask(question: string, ctx: BestieContext): BestieReply {
  const q = question.toLowerCase()
  const has = (re: RegExp) => re.test(q)
  const { guide } = ctx
  const { palette, routine, hair } = guide
  const occasion = OCCASION_WORDS.find(([, re]) => re.test(q))?.[0]
  const plan = occasion && planOccasion(ctx, occasion)
  const step = (id: string) => routine.am.find((s) => s.id === id)!
  const reply = (topic: BestieReply['topic'], text: string): BestieReply => ({ topic, text })
  const guess = (topic: BestieReply['topic'], text: string): BestieReply => ({ topic, text, loose: true })

  if (has(/\b(whiten\w*|lighten\w*|bleach\w*|fairer|(lighter|whiter) skin)\b/) && !has(/\bhair\b/))
    return { text: 'I do not help change the colour of your skin. Your shade is yours. Ask me which sunscreen to use, or which colours to wear.' }
  if (has(/\b(rash|mole|infection|eczema|rosacea|psoriasis|bleeding|swollen|painful|allerg\w*)\b/))
    return { text: 'That one is for a dermatologist, not for me. I can tell you which gentle moisturiser or sunscreen type suits you.' }
  // "can I use X with Y": two actives that the dataset says not to layer
  const clash = SKIN.conflicts.find((c) => [c.a, c.b].every((side) => side.toLowerCase().split(/ or |, /).some((name) => q.includes(name.trim()))))
  if (clash) return reply('routine', `${clash.why} ${clash.rule}`)
  if (has(/\b(ice|icing)\b/)) {
    const i = routine.ice
    return reply('routine', i.seconds ? `Up to ${i.seconds} seconds, total. ${i.how} ${i.skipIf}` : `${i.how} ${i.skipIf}`)
  }
  if (has(/\b(teeth|tooth)\b/) || (has(/\bbrush/) && !has(/\bhair\b/))) return reply('routine', routine.brush.how)
  if (has(/\b(sunscreen|sun screen|spf|sunblock)\b/)) return reply('routine', `For you: ${step('sunscreen').product}. ${step('sunscreen').why}`)
  if (has(/\bmoist/)) return reply('routine', `${step('moisturise').product}, morning and night. ${step('moisturise').why}`)
  if (has(/\b(cleanser|cleanse|face wash|wash my face)\b/)) return reply('routine', `${step('cleanse').product}. ${step('cleanse').why}`)
  if (has(/\b(lip|lips|lipstick|gloss)\b/)) {
    const lip = plan?.colours.find((c) => c.wear === 'your lip') ?? (occasion ? palette.lips[1]! : null)
    return reply('colours', lip
      ? `Wear ${lip.name.toLowerCase()} for that. It is made for your ${guide.seasonName} colouring.`
      : `Every day: ${palette.lips[0]!.name.toLowerCase()}. Polished: ${palette.lips[1]!.name.toLowerCase()}. Going out: ${palette.lips[2]!.name.toLowerCase()}.`)
  }
  if (has(/\bblush\b/)) return reply('colours', `${palette.blush.name}. Wear ${palette.blush.wear}.`)
  if (has(/\b(jewellery|jewelry|metal|gold|silver|earrings)\b/)) return reply('colours', `Your metal: ${palette.metal.toLowerCase()}.`)
  const concern = !plan && ALL.find((c) => c.id === CONCERN_WORDS.find(([, re]) => re.test(q))?.[0])
  if (concern) {
    const mine = guide.findings.some((f) => f.id === concern.id)
    const active = concern.ingredients[0]
    return reply('routine', [
      mine ? 'This one is in your plan already.' : '',
      concern.why,
      ...concern.do.slice(0, 3),
      active ? `Look for ${active.name.toLowerCase()}${active.strength === 'any' ? '' : ` (${active.strength})`}.` : '',
      concern.expect,
      concern.seeAPro,
    ].filter(Boolean).join(' '))
  }
  if (has(/\b(haircut|hair cut|cut|fringe|bangs)\b/))
    return reply('hair', `I would try: ${hair.cuts.map((c) => c.name.toLowerCase()).join(', ')}. ${hair.cuts[0]!.why} Skip: ${hair.skip.toLowerCase()}`)
  if (has(/\b(hair colou?r|dye|highlights)\b/))
    return guess('hair', `Ask your stylist about ${hair.colours.map((c) => c.name.toLowerCase()).join(' or ')}.`)
  if (has(/\b(hair|curls?|ponytail)\b/)) return plan ? reply('hair', plan.hair) : guess('hair', hair.tip)
  if (has(/\b(avoid|not wear|don't wear|dont wear)\b/))
    return reply('colours', `Keep these away from your face: ${palette.avoid.map((c) => c.name.toLowerCase()).join(', ')}.`)
  if (has(/\b(colou?rs?)\b/)) {
    const list = plan ? plan.colours : palette.best.slice(0, 4)
    return (plan ? reply : guess)('colours', `Reach for ${list.map((c) => c.name.toLowerCase()).join(', ')}. That is your ${guide.seasonName} side.`)
  }
  if (has(/\b(buy|shop|shopping|products?)\b/))
    return guess('shelf', `Start with sunscreen: ${step('sunscreen').product}. Then ${step('moisturise').product} and ${step('cleanse').product}.${guide.findings[0] ? ` After those, the first thing on your list is ${guide.findings[0].title.toLowerCase()}.` : ''} Your shop tab has the rest, and what to look for on the label.`)
  if (has(/\b(routine|skin ?care|regimen)\b/) && !plan) {
    const names = (steps: typeof routine.am) => steps.map((s) => s.title.toLowerCase()).join(', ')
    const t = routine.pm.find((s) => s.id === 'target')
    return reply('routine', `Morning: ${names(routine.am)}. Night: ${names(routine.pm)}.${t ? ` Your extra: ${t.product}. ${t.why}` : ''}`)
  }
  if (plan)
    return reply('occasion', `${plan.headline} ${plan.hair} Wear ${plan.colours.map((c) => `${c.name.toLowerCase()} as ${c.wear}`).join(', ')}.`)
  return { text: UNKNOWN }
}
