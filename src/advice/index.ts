import type { Answers, HairConcernId, Question, Reading, SignalId, SkinConcernId } from '../types'
import { MIN_CONFIDENCE, zoneWords } from './guide'

export { buildGuide } from './guide'
export { OCCASIONS, planOccasion } from './occasions'
export { ask, describe, SUGGESTED, UNKNOWN } from './ask'

type Option = [value: string, label: string, hint?: string]
const opts = (...options: Option[]) => options.map(([value, label, hint]) => ({ value, label, ...(hint && { hint }) }))

export const QUESTIONS: Question[] = [
  {
    id: 'skinType',
    ask: 'A few hours after you wash your face, what does your skin look like?',
    help: 'Think of your bare face around midday, before you touch it up.',
    unsure: 'normal',
    options: opts(
      ['oily', 'Shiny all over', 'Forehead, nose and cheeks all look greasy'],
      ['combination', 'Shiny in the middle only', 'Forehead and nose shine, cheeks don’t'],
      ['dry', 'Tight, rough or flaky', 'It feels stretched and may peel'],
      ['normal', 'Comfortable', 'Not shiny and not tight'],
    ),
  },
  {
    id: 'sensitive',
    ask: 'When you try a new face product, does your skin react?',
    help: 'A new face wash, cream, sunscreen or makeup. Reacting means it stings, itches or turns red.',
    unsure: 'a-little',
    options: opts(['yes', 'Yes, often'], ['a-little', 'Now and then'], ['no', 'Almost never']),
  },
  {
    id: 'skinConcerns',
    multi: true,
    ask: 'What do you want to fix about your skin?',
    help: 'Pick everything that fits.',
    options: opts(
      ['breakouts', 'Pimples', 'Spots that come and go'],
      ['blackheads-pores', 'Blackheads or large pores', 'Tiny dark dots, mostly on the nose'],
      ['redness', 'Redness', 'Cheeks or nose that stay red'],
      ['dark-spots', 'Dark marks', 'Left behind by pimples or sun'],
      ['dark-circles', 'Dark under-eyes', 'Shadows or puffiness under the eyes'],
      ['dullness', 'Dull skin', 'Looks tired, no glow'],
      ['texture', 'Rough or bumpy skin', 'Not smooth to the touch'],
      ['dryness', 'Dry patches', 'Flaky areas'],
      ['fine-lines', 'Fine lines', 'Small lines around the eyes or mouth'],
    ),
  },
  {
    id: 'sun',
    ask: 'On a normal day, how long are you outside in daylight?',
    help: 'This decides how strong your sunscreen needs to be.',
    unsure: 'some-sun',
    options: opts(['mostly-indoors', 'Under 30 minutes'], ['some-sun', '30 minutes to 2 hours'], ['lots-of-sun', 'More than 2 hours']),
  },
  {
    id: 'hairTexture',
    ask: 'When your hair dries on its own, what shape is it?',
    help: 'No blow-dryer, no styling. Just how it grows.',
    unsure: 'straight',
    options: opts(
      ['straight', 'Straight', 'No bend at all'],
      ['wavy', 'Wavy', 'Loose S-shaped bends'],
      ['curly', 'Curly', 'Springy loops or ringlets'],
      ['coily', 'Coily', 'Tight coils or zigzags'],
    ),
  },
  {
    id: 'hairLength',
    ask: 'How long is your hair right now?',
    options: opts(['short', 'Short', 'Above your jaw'], ['medium', 'Medium', 'Between your jaw and shoulders'], ['long', 'Long', 'Past your shoulders']),
  },
  {
    id: 'hairVolume',
    ask: 'How thick is your hair?',
    help: 'Look at your parting. The more scalp you see, the thinner the hair.',
    unsure: 'medium',
    options: opts(['fine', 'Thin or flat', 'Lies flat, scalp shows easily'], ['medium', 'In between'], ['thick', 'Thick and full', 'Lots of hair, hard to see the scalp']),
  },
  {
    id: 'hairConcerns',
    multi: true,
    ask: 'What do you want to fix about your hair?',
    help: 'Pick everything that fits.',
    options: opts(
      ['frizz', 'Frizz', 'Puffy or flyaway, worse in damp weather'],
      ['breakage', 'Breakage or split ends', 'Hair snaps, ends look frayed'],
      ['dry-ends', 'Dry ends', 'Ends feel rough, like straw'],
      ['low-volume', 'Flat hair', 'Goes flat soon after washing'],
      ['thinning', 'Thinning or hair loss', 'More scalp showing than before'],
      ['greys', 'Grey hair', 'Lighter strands coming in'],
    ),
  },
  {
    id: 'scalp',
    ask: 'How is your scalp?',
    help: 'Your scalp is the skin under your hair.',
    unsure: 'balanced',
    options: opts(
      ['oily', 'Greasy', 'Hair looks oily a day after washing'],
      ['dry-flaky', 'Flaky or itchy', 'White flakes on your shoulders, or itching'],
      ['balanced', 'Fine', 'No flakes and no grease'],
    ),
  },
  {
    id: 'styles',
    ask: 'Which haircuts and outfits should I show you?',
    help: 'I use this to pick the cuts and clothes I draw on your photo.',
    unsure: 'any',
    options: opts(['feminine', 'Women’s styles'], ['masculine', 'Men’s styles'], ['any', 'Both']),
  },
  {
    id: 'vibe',
    ask: 'Last one. What look are you going for?',
    unsure: 'classic',
    options: opts(
      ['professional', 'Polished', 'Neat and office-ready'],
      ['trendy', 'Trendy', 'What’s in right now'],
      ['classic', 'Classic', 'Simple, never dated'],
      ['bold', 'Bold', 'Made to stand out'],
      ['soft', 'Soft', 'Natural and low effort'],
    ),
  },
]

/** True when every question has a valid answer. A plan saved by an older build may not. */
export function answered(a: Partial<Answers> | null | undefined): a is Answers {
  return Boolean(a) && QUESTIONS.every((q) => {
    const value: unknown = a![q.id]
    const known = (v: unknown) => q.options.some((o) => o.value === v)
    return q.multi ? Array.isArray(value) && value.every(known) : known(value)
  })
}

// A concern the photo can show, and how to say what was seen.
const SKIN_TICK: Partial<Record<SignalId, [SkinConcernId, string]>> = {
  redness: ['redness', 'some redness'],
  'under-eye-shadow': ['dark-circles', 'darker under-eyes'],
  texture: ['texture', 'uneven texture'],
}
const HAIR_TICK: Partial<Record<SignalId, [HairConcernId, string]>> = { frizz: ['frizz', 'some frizz'], greys: ['greys', 'lighter strands'] }

const visible = (r: Reading) => r.signals.filter((s) => s.level !== 'none' && s.confidence >= MIN_CONFIDENCE)

/** Skin type from where the face shines. A photo cannot tell dry from comfortable, so no shine reads as comfortable. */
function skinType(r: Reading): Answers['skinType'] | undefined {
  if (r.guesses.skinType) return r.guesses.skinType
  const shine = r.signals.find((s) => s.id === 'shine')
  if (!shine || shine.confidence < MIN_CONFIDENCE) return undefined
  if (shine.level === 'none') return 'normal'
  if (!shine.zones.includes('forehead') && !shine.zones.includes('nose')) return undefined
  const cheeks = shine.zones.filter((z) => z === 'left-cheek' || z === 'right-cheek').length
  return cheeks === 2 ? 'oily' : cheeks === 0 ? 'combination' : undefined
}

function ticks(r: Reading) {
  const signals = visible(r)
  const skin = signals.flatMap((s) => (SKIN_TICK[s.id] ? [SKIN_TICK[s.id]!] : []))
  const hair = signals.flatMap((s) => (HAIR_TICK[s.id] ? [HAIR_TICK[s.id]!] : []))
  if (r.guesses.hairVolume === 'fine') hair.push(['low-volume', 'hair that sits flat'])
  return { skin, hair }
}

/** What the photo suggests for each question. The person sees these marked and can change every one. */
export function guessAnswers(r: Reading): Partial<Answers> {
  const { skin, hair } = ticks(r)
  const type = skinType(r)
  return {
    ...r.guesses,
    ...(type && { skinType: type }),
    ...(skin.length && { skinConcerns: skin.map(([id]) => id) }),
    ...(hair.length && { hairConcerns: hair.map(([id]) => id) }),
  }
}

const SEEN = {
  skinType: {
    oily: 'your forehead, nose and cheeks all catch the light',
    combination: 'your forehead and nose catch the light and your cheeks don’t',
    normal: 'I see no shine on your face. If it feels tight or flaky, pick that one',
    dry: 'your skin looks matte',
  },
  hairTexture: { straight: 'the strands run straight', wavy: 'the strands bend', curly: 'the strands curl', coily: 'the strands coil tightly' },
  hairLength: { short: 'your hair ends above your jaw', medium: 'your hair ends near your shoulders', long: 'your hair runs past your shoulders' },
  hairVolume: { fine: 'your hair sits close to your head', medium: 'your hair has medium fullness', thick: 'your hair stands full around your head' },
} as const

/** Why each guess was made, in words, so the person can judge it. One entry per guessed question. */
export function photoSays(r: Reading): Partial<Record<keyof Answers, string>> {
  const guess = guessAnswers(r)
  const { skin, hair } = ticks(r)
  const out: Partial<Record<keyof Answers, string>> = {}
  for (const id of ['skinType', 'hairTexture', 'hairLength', 'hairVolume'] as const) {
    const value = guess[id]
    if (value) out[id] = `Based on your photo: ${(SEEN[id] as Record<string, string>)[value]}.`
  }
  const seen = (list: [string, string][]) => `Based on your photo, I ticked what I can see: ${list.map(([, words]) => words).join(', ')}. Add anything a photo can’t show.`
  if (skin.length) out.skinConcerns = seen(skin)
  if (hair.length) out.hairConcerns = seen(hair)
  return out
}

// "cheeks are", "nose is", "forehead and nose are"
const verb = (where: string, one: string, many: string) => (where.includes(' and ') || where.endsWith('s') ? many : one)
const SAID: Record<SignalId, (where: string) => string> = {
  shine: (w) => `Your ${w} ${verb(w, 'is', 'are')} catching the light. That usually means oil by midday.`,
  redness: (w) => `Your ${w} ${verb(w, 'looks', 'look')} a little redder than the rest of your face.`,
  'under-eye-shadow': () => 'Your under-eyes are darker than your cheeks.',
  texture: (w) => `The skin on your ${w} looks a little uneven in texture.`,
  spots: (w) => `I can see a few small marks on your ${w}.`,
  'uneven-tone': () => 'Your skin tone shifts a little from one area to the next.',
  frizz: () => 'There’s some frizz around the outline of your hair.',
  greys: () => 'I can see some lighter strands in your hair.',
}
const LENGTH: Record<Answers['hairLength'], string> = { short: 'short', medium: 'about shoulder length', long: 'long' }
const VOLUME: Record<Answers['hairVolume'], string> = { fine: 'on the fine side', medium: 'medium in volume', thick: 'thick' }

/** What the bestie says right after looking: what it noticed, in the order a person cares about. */
export function noticed(r: Reading): string[] {
  const signals = visible(r)
  const lines = signals.map((s) => SAID[s.id](zoneWords(s.zones.length ? s.zones : ['forehead'])))
  if (!signals.some((s) => !['frizz', 'greys'].includes(s.id))) lines.push('Your skin looks even in this photo. One photo can’t show everything, so I’ll ask.')
  const g = r.guesses
  const hair = [g.hairLength && LENGTH[g.hairLength], g.hairVolume && VOLUME[g.hairVolume], g.hairTexture].filter(Boolean)
  if (hair.length) lines.push(`Your hair looks ${hair.join(', ')}.`)
  lines.push(
    r.faceShape.confidence < 0.5 ? `Your face looks closest to ${r.faceShape.shape}.` : `Your face shape is ${r.faceShape.shape}.`,
    `Your colouring reads ${r.undertone}.`,
  )
  if (r.signals.length && r.signals.every((s) => s.confidence < MIN_CONFIDENCE)) lines.push('The light here makes me less sure, so I’ll check everything with you.')
  lines.push('A few quick questions, and I’ll build your plan.')
  return lines
}
