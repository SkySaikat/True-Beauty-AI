import type { Question, Reading } from '../types'
import { seasonName } from './palettes'

export { buildGuide } from './guide'
export { OCCASIONS, planOccasion } from './occasions'
export { ask, SUGGESTED } from './ask'

const opts = (...pairs: [string, string][]) => pairs.map(([value, label]) => ({ value, label }))

export const QUESTIONS: Question[] = [
  { id: 'skinType', ask: 'First things first. How does your skin usually feel by lunch?', options: opts(['oily', 'Shiny'], ['dry', 'Tight'], ['combination', 'Shiny T-zone'], ['normal', 'Pretty chill'], ['sensitive', 'Easily upset']) },
  { id: 'concern', ask: 'What do you want help with most?', options: opts(['breakouts', 'Breakouts'], ['dullness', 'Dull days'], ['dryness', 'Dry patches'], ['dark-circles', 'Under-eyes'], ['texture', 'Texture'], ['none', 'Just maintain']) },
  { id: 'sun', ask: 'How much sun do you get, honestly?', options: opts(['mostly-indoors', 'Mostly inside'], ['some-sun', 'Some'], ['lots-of-sun', 'Loads']) },
  { id: 'hairTexture', ask: 'Now hair. What does it do when you leave it alone?', options: opts(['straight', 'Straight'], ['wavy', 'Wavy'], ['curly', 'Curly'], ['coily', 'Coily']) },
  { id: 'hairLength', ask: 'And how long is it right now?', options: opts(['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']) },
  { id: 'vibe', ask: 'Last one. What vibe are we going for?', options: opts(['professional', 'Professional'], ['trendy', 'Trendy'], ['classic', 'Classic'], ['bold', 'Bold'], ['soft', 'Soft']) },
]

export function scanLines(r: Reading): string[] {
  const shape = r.faceShape.shape
  const ratio = r.faceShape.ratios.lengthToWidth.toFixed(2)
  const undertone = r.undertoneConfidence < 0.5
    ? `I think your undertone leans ${r.undertone}, but the light in this photo makes me less sure.`
    : `Your undertone reads ${r.undertone}. I saw that in your skin.`
  const face = r.faceShape.confidence < 0.5
    ? `Your face looks closest to ${shape}, though the light and angle make me less sure.`
    : `Your face is ${ratio} times as long as it is wide, so I am reading ${shape}.`
  const lines = [
    undertone,
    face,
    `Your skin sits in the ${r.depth} range, with ${r.contrast} contrast between your features.`,
    r.hair
      ? `I checked your hair and eyes against your skin. That is where the ${r.contrast} contrast comes from.`
      : `Your hair was out of frame, so I worked from your skin and eyes.`,
    `Put together, you read ${seasonName(r.season)}. I have colours for that.`,
  ]
  if (!r.whiteBalanced) lines.push('I could not correct for the colour of your light, so check these again by a window.')
  return lines
}
