import type { BestieContext, BestieReply, OccasionId } from '../types'
import { planOccasion } from './occasions'

export const SUGGESTED: string[] = [
  'What lipstick for a date?',
  'How long do I ice my face?',
  'Which sunscreen?',
  'Which moisturiser?',
  'How do I wear my hair for a date tonight?',
  'How long should I brush?',
  'What colours should I wear?',
  'What should I buy first?',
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
  const { guide, answers } = ctx
  const { palette, routine, hair } = guide
  const occasion = OCCASION_WORDS.find(([, re]) => re.test(q))?.[0]
  const plan = occasion && planOccasion(ctx, occasion)
  const step = (id: string) => routine.am.find((s) => s.id === id)!
  const reply = (topic: BestieReply['topic'], text: string): BestieReply => ({ topic, text })

  if (has(/\b(whiten\w*|lighten\w*|bleach\w*|fairer|(lighter|whiter) skin)\b/) && !has(/\bhair\b/))
    return { text: 'I do not help change the colour of your skin. Your shade is yours. Ask me which sunscreen to use, or which colours to wear.' }
  if (has(/\b(rash|mole|infection|eczema|rosacea|psoriasis|bleeding|swollen|painful|allerg\w*)\b/))
    return { text: 'That one is for a dermatologist, not for me. I can tell you which gentle moisturiser or sunscreen type suits you.' }
  if (has(/\b(ice|icing)\b/)) {
    const i = routine.ice
    return reply('routine', i.seconds ? `Up to ${i.seconds} seconds, total. ${i.how} ${i.skipIf}` : `${i.how} ${i.skipIf}`)
  }
  if (has(/\b(teeth|tooth)\b/) || (has(/\bbrush/) && !has(/\bhair\b/))) return reply('routine', routine.brush.how)
  if (has(/\b(sunscreen|sun screen|spf|sunblock)\b/)) return reply('routine', `For you: ${step('sunscreen').product}. ${step('sunscreen').why}`)
  if (has(/\bmoist/)) return reply('routine', `${step('moisturise').product}, morning and night. It suits your ${answers.skinType} skin.`)
  if (has(/\b(cleanser|cleanse|face wash|wash my face)\b/)) return reply('routine', `Use ${step('cleanse').product}, morning and night.`)
  if (has(/\b(lip|lips|lipstick|gloss)\b/)) {
    const lip = plan?.colours.find((c) => c.wear === 'your lip') ?? (occasion ? palette.lips[1]! : null)
    return reply('colours', lip
      ? `Wear ${lip.name.toLowerCase()} for that. It is made for your ${guide.seasonName} colouring.`
      : `Every day: ${palette.lips[0]!.name.toLowerCase()}. Polished: ${palette.lips[1]!.name.toLowerCase()}. Going out: ${palette.lips[2]!.name.toLowerCase()}.`)
  }
  if (has(/\bblush\b/)) return reply('colours', `${palette.blush.name}. Wear ${palette.blush.wear}.`)
  if (has(/\b(jewellery|jewelry|metal|gold|silver|earrings)\b/)) return reply('colours', `Your metal: ${palette.metal.toLowerCase()}.`)
  if (has(/\b(haircut|hair cut|cut|fringe|bangs)\b/))
    return reply('hair', `I would try: ${hair.cuts.map((c) => c.name.toLowerCase()).join(', ')}. ${hair.cuts[0]!.why} Skip: ${hair.skip.toLowerCase()}`)
  if (has(/\b(hair colou?r|dye|highlights)\b/))
    return reply('hair', `Ask your stylist about ${hair.colours.map((c) => c.name.toLowerCase()).join(' or ')}.`)
  if (has(/\b(hair|curls?|ponytail)\b/)) return reply('hair', plan ? plan.hair : hair.tip)
  if (has(/\b(avoid|not wear|don't wear|dont wear)\b/))
    return reply('colours', `Keep these away from your face: ${palette.avoid.map((c) => c.name.toLowerCase()).join(', ')}.`)
  if (has(/\b(colou?rs?)\b/)) {
    const list = plan ? plan.colours : palette.best.slice(0, 4)
    return reply('colours', `Reach for ${list.map((c) => c.name.toLowerCase()).join(', ')}. That is your ${guide.seasonName} side.`)
  }
  if (has(/\b(buy|shop|shopping|products?)\b/))
    return reply('shelf', `Start with ${guide.shelf.find((s) => s.id === 'sunscreen')!.title}, then ${guide.shelf.find((s) => s.id === 'moisturiser')!.title}. Your shelf has the rest and what to look for.`)
  if (has(/\b(routine|skin ?care|skin|morning|night|breakouts?|acne|pimples?|dull\w*|dark circles?|texture|dry)\b/) && !plan) {
    const names = (steps: typeof routine.am) => steps.map((s) => s.title.toLowerCase()).join(', ')
    const t = routine.pm.find((s) => s.id === 'target')
    return reply('routine', `Morning: ${names(routine.am)}. Night: ${names(routine.pm)}.${t ? ` Your extra: ${t.product}. ${t.why}` : ''}`)
  }
  if (plan)
    return reply('occasion', `${plan.headline} ${plan.hair} Wear ${plan.colours.map((c) => `${c.name.toLowerCase()} as ${c.wear}`).join(', ')}.`)
  return { text: 'I do not have a good answer for that one, and I will not make one up. Ask me which sunscreen to use, or how to wear your hair for a date.' }
}
