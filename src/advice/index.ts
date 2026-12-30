import type { Answers, HairConcernId, Question, Reading, SignalId, SkinConcernId } from '../types'
import { MIN_CONFIDENCE, zoneWords } from './guide'

export { buildGuide } from './guide'
export { OCCASIONS, planOccasion } from './occasions'
export { ask, describe, SUGGESTED, UNKNOWN } from './ask'

const opts = (...pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }))

export const QUESTIONS: Question[] = [
  { id: 'skinType', ask: 'How does your skin feel by lunch?', options: opts(['oily', 'Shiny all over'], ['combination', 'Shiny T-zone'], ['dry', 'Tight or flaky'], ['normal', 'Comfortable']) },
  { id: 'sensitive', ask: 'Do new products sting or turn you red?', options: opts(['yes', 'Often'], ['a-little', 'Sometimes'], ['no', 'Never']) },
  { id: 'skinConcerns', multi: true, ask: 'What bothers you about your skin? Pick all that fit.', options: opts(['breakouts', 'Breakouts'], ['blackheads-pores', 'Blackheads or pores'], ['redness', 'Redness'], ['dark-spots', 'Marks that linger'], ['dark-circles', 'Under-eyes'], ['dullness', 'Dullness'], ['texture', 'Rough texture'], ['dryness', 'Dry patches'], ['fine-lines', 'Fine lines']) },
  { id: 'sun', ask: 'How much sun do you get, honestly?', options: opts(['mostly-indoors', 'Mostly inside'], ['some-sun', 'Some'], ['lots-of-sun', 'Loads']) },
  { id: 'hairTexture', ask: 'Now hair. What does it do when you leave it alone?', options: opts(['straight', 'Straight'], ['wavy', 'Wavy'], ['curly', 'Curly'], ['coily', 'Coily']) },
  { id: 'hairLength', ask: 'How long is it right now?', options: opts(['short', 'Above the jaw'], ['medium', 'To the shoulders'], ['long', 'Past the shoulders']) },
  { id: 'hairVolume', ask: 'And how much of it is there?', options: opts(['fine', 'Fine or flat'], ['medium', 'In between'], ['thick', 'Thick or full']) },
  { id: 'hairConcerns', multi: true, ask: 'What bothers you about your hair? Pick all that fit.', options: opts(['frizz', 'Frizz'], ['breakage', 'Breakage or split ends'], ['dry-ends', 'Dry ends'], ['low-volume', 'No volume'], ['thinning', 'Thinning'], ['greys', 'Greys']) },
  { id: 'scalp', ask: 'How is your scalp?', options: opts(['oily', 'Greasy fast'], ['dry-flaky', 'Flaky or itchy'], ['balanced', 'No trouble']) },
  { id: 'vibe', ask: 'Last one. What vibe are we going for?', options: opts(['professional', 'Professional'], ['trendy', 'Trendy'], ['classic', 'Classic'], ['bold', 'Bold'], ['soft', 'Soft']) },
]

const SKIN_TICK: Partial<Record<SignalId, SkinConcernId>> = { redness: 'redness', 'under-eye-shadow': 'dark-circles', texture: 'texture' }
const HAIR_TICK: Partial<Record<SignalId, HairConcernId>> = { frizz: 'frizz', greys: 'greys' }

const visible = (r: Reading) => r.signals.filter((s) => s.level !== 'none' && s.confidence >= MIN_CONFIDENCE)

/** What the photo suggests for each question. The person sees these ticked and can change every one. */
export function guessAnswers(r: Reading): Partial<Answers> {
  const signals = visible(r)
  const skinConcerns = signals.flatMap((s) => SKIN_TICK[s.id] ?? [])
  const hairConcerns = [...signals.flatMap((s) => HAIR_TICK[s.id] ?? []), ...(r.guesses.hairVolume === 'fine' ? (['low-volume'] as const) : [])]
  return { ...r.guesses, ...(skinConcerns.length && { skinConcerns }), ...(hairConcerns.length && { hairConcerns }) }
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
