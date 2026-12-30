import type { Answers, FaceShape, Guide, Reading, ShelfItem, Step } from '../types'
import { season, seasonName } from './palettes'

// Source: American Dental Association (brush twice a day for two minutes, fluoride, soft bristles).
export const BRUSH_SECONDS = 120
// Source: Cleveland Clinic, facial icing (wrap it, keep it moving, skip if sensitive or broken capillaries). It gives no time limit; 60s is our own cautious cap.
export const ICE_MAX_SECONDS = 60
// Source: American Academy of Dermatology (broad-spectrum, SPF 30+, 15 minutes before, every two hours outdoors and after swimming or sweating).
const REAPPLY = 'Put it on 15 minutes before you head out. Reapply every two hours outside, and after swimming or sweating.'
// Source: Skin Cancer Foundation (about a nickel-sized amount for the face).
const AMOUNT = 'Use about a nickel-sized blob for your face, plus more for neck and ears.'

// [short, medium, long, why]
const CUTS: Record<FaceShape, [string, string, string, string][]> = {
  oval: [
    ['Textured crop', 'Collarbone lob', 'Long layers', 'Your oval shape carries most lines, so this one is about movement.'],
    ['Soft pixie with a side sweep', 'Curtain bangs with a mid cut', 'Curtain bangs with long hair', 'A parted fringe puts the focus on your eyes and cheekbones.'],
    ['Blunt short bob', 'Blunt shoulder cut', 'Blunt long cut', 'One clean line shows off your balance.'],
  ],
  round: [
    ['Pixie with height on top', 'Long lob below the chin', 'Long layers from below the chin', 'Length and lift draw the eye up and down your round shape.'],
    ['Side-swept crop', 'Deep side-part lob', 'Deep side part with long layers', 'A diagonal line adds angles to soft curves.'],
    ['Tapered sides, fuller top', 'Face-framing mid layers', 'Long face-framing pieces', 'Pieces that start low keep things long and sleek.'],
  ],
  square: [
    ['Soft, piecey pixie', 'Wavy lob', 'Long soft layers', 'Soft edges play nicely against your strong jaw.'],
    ['Long side fringe crop', 'Side-swept bangs, mid length', 'Side-swept bangs with long hair', 'A sweeping fringe softens your corners and frames your eyes.'],
    ['Rounded short bob', 'Rounded shoulder shag', 'Long shag', 'Rounded layers echo and balance your angles.'],
  ],
  heart: [
    ['Chin-length bob', 'Lob with ends flipped under', 'Long layers from the chin down', 'Fullness low down balances your wider forehead and finer chin.'],
    ['Side-fringe pixie', 'Curtain bangs with a lob', 'Curtain bangs with long layers', 'A parted fringe frames the top of your heart shape.'],
    ['Ear-tuck crop with soft nape', 'Mid shag', 'Long shag with low volume', 'Texture around the jaw gives you width where you want it.'],
  ],
  oblong: [
    ['Crop with a full fringe', 'Chin-to-shoulder bob with bangs', 'Long layers with full bangs', 'A fringe breaks up the length of your face beautifully.'],
    ['Side-volume pixie', 'Wavy shoulder cut', 'Long waves with side volume', 'Width at the sides balances a longer shape.'],
    ['Short rounded bob', 'Layered lob', 'Cheekbone layers', 'Layers at cheek level bring the eye across.'],
  ],
  diamond: [
    ['Fringe-forward pixie', 'Chin-length lob', 'Layers from the chin down', 'Fullness at chin level balances your wide cheekbones.'],
    ['Side-swept crop', 'Side-part shoulder cut', 'Deep side part with long hair', 'A side part flatters your narrow forehead and shows those cheekbones.'],
    ['Tuck-behind-the-ear crop', 'Soft curtain bangs, mid cut', 'Soft curtain bangs, long', 'Curtain pieces widen the look of your forehead.'],
  ],
}

const TEXTURE_NOTE: Record<Answers['hairTexture'], string> = {
  straight: 'On straight hair, ask for soft ends so it moves.',
  wavy: 'On your waves, ask for layers that let them bend.',
  curly: 'Ask for it cut dry, curl by curl.',
  coily: 'Ask for it shaped dry, with shrinkage in mind.',
}

const SKIP: Record<Answers['hairTexture'], Record<Answers['hairLength'], string>> = {
  straight: { short: 'Heavy waxes that clump.', medium: 'Lots of choppy thinning.', long: 'One heavy curtain with no shape.' },
  wavy: { short: 'Razor cutting, it can frizz.', medium: 'Brushing your waves out dry.', long: 'Very heavy, one-length weight.' },
  curly: { short: 'Thinning shears.', medium: 'Brushing curls dry.', long: 'A blunt cut done on wet, stretched hair.' },
  coily: { short: 'Cutting it wet and stretched.', medium: 'Tight styles that pull at your edges.', long: 'Tight styles that pull at your edges.' },
}

// Source: American Academy of Dermatology (detangle curly hair wet with leave-in and wide tooth comb, never dry; 100 strokes is a myth; do not tug).
const HAIR_TIP: Record<Answers['hairTexture'], string> = {
  straight: 'Brush only as much as you need to style, gently, ends first. The 100-strokes thing is a myth.',
  wavy: 'Detangle in the shower with conditioner and a wide-tooth comb, ends first. Then scrunch, do not brush it out.',
  curly: 'Never brush curls dry. Soak them, add leave-in, then use fingers or a wide-tooth comb from the ends up.',
  coily: 'Never brush coils dry. Work in sections with water and leave-in, fingers or a wide-tooth comb, ends first.',
}

const VIBE_STYLE: Record<Answers['vibe'], string> = {
  professional: 'For your polished vibe, a clean parting does a lot.',
  trendy: 'For your trendy vibe, play with a clip or a new parting.',
  classic: 'For your classic vibe, keep it smooth and simple.',
  bold: 'For your bold vibe, go for volume.',
  soft: 'For your soft vibe, leave a few loose pieces.',
}

const CLEANSER: Record<Answers['skinType'], string> = {
  oily: 'a gentle foaming gel cleanser',
  dry: 'a creamy, non-foaming cleanser',
  combination: 'a gentle gel cleanser',
  normal: 'a gentle lotion cleanser',
  sensitive: 'a fragrance-free milky cleanser',
}
export const MOISTURISER: Record<Answers['skinType'], string> = {
  oily: 'a light, oil-free gel moisturiser',
  dry: 'a rich cream moisturiser',
  combination: 'a light lotion moisturiser',
  normal: 'a lotion moisturiser',
  sensitive: 'a fragrance-free barrier cream',
}
const SUN_BASE: Record<Answers['skinType'], string> = {
  oily: 'oil-free fluid',
  dry: 'hydrating cream',
  combination: 'light lotion',
  normal: 'lotion',
  sensitive: 'fragrance-free mineral (zinc oxide)',
}

export function sunscreenType(a: Answers): string {
  // Source: Skin Cancer Foundation (SPF 50 for long days outdoors).
  const spf = a.sun === 'lots-of-sun' ? 'SPF 50, water-resistant' : 'SPF 30 or higher'
  return `a broad-spectrum ${SUN_BASE[a.skinType]} sunscreen, ${spf}`
}

type Target = { title: string; product: string; why: string; lookFor: string[]; skip: string[] }

function target(a: Answers): Target | null {
  const gentle = a.skinType === 'sensitive'
  const hydrate: Target = {
    title: 'Hydrating serum', product: 'a hyaluronic acid serum',
    why: 'Water first, then moisturiser to hold it in.',
    lookFor: ['hyaluronic acid', 'glycerin'], skip: ['heavy fragrance'],
  }
  const smooth: Target = {
    title: 'Gentle exfoliant twice a week', product: 'a mild lactic acid lotion',
    why: 'It buffs away the dull top layer. Wear your sunscreen the next day, no excuses.',
    lookFor: ['lactic acid', 'low strength'], skip: ['gritty scrubs', 'using it every night'],
  }
  switch (a.concern) {
    case 'none': return null
    case 'dryness': return hydrate
    case 'dullness':
    case 'texture': return gentle ? hydrate : smooth
    case 'breakouts': return {
      title: gentle ? 'Calming serum' : 'Clarifying step some nights',
      product: gentle ? 'a niacinamide serum' : 'a salicylic acid liquid',
      why: 'It helps keep pores clear. If breakouts hang around, a dermatologist is your best next stop.',
      lookFor: [gentle ? 'niacinamide' : 'salicylic acid', 'non-comedogenic'], skip: ['harsh scrubs', 'picking'],
    }
    case 'dark-circles': return {
      title: 'Eye cream', product: 'a hydrating eye cream',
      why: 'Hydrated under-eyes sit better under concealer. Sleep helps too.',
      lookFor: ['glycerin', 'caffeine'], skip: ['fragrance near the eyes'],
    }
  }
}

function ice(a: Answers): Guide['routine']['ice'] {
  const skipIf = 'Skip it if your skin is sensitive, red, broken, has broken capillaries, or just had a peel or laser.'
  return a.skinType === 'sensitive'
    ? { seconds: 0, how: 'No ice for you. A cool, damp cloth is plenty.', skipIf }
    : { seconds: ICE_MAX_SECONDS, how: 'Wrap one cube in a thin cloth and keep it moving in small circles. Never bare ice. Stop if it stings.', skipIf }
}

const brush = {
  seconds: BRUSH_SECONDS,
  how: 'Teeth: two minutes, twice a day, soft brush, fluoride toothpaste, gentle pressure. About 30 seconds per corner of your mouth.',
}

function routine(a: Answers): Guide['routine'] {
  const t = target(a)
  const iced = ice(a)
  const cleanser: Step = { id: 'cleanse', title: 'Cleanse', product: CLEANSER[a.skinType], why: 'Clean without feeling tight.' }
  const moisturiser: Step = { id: 'moisturise', title: 'Moisturise', product: MOISTURISER[a.skinType], why: `Picked for your ${a.skinType} skin.` }
  const teeth: Step = { id: 'brush', title: 'Brush your teeth', product: 'a soft toothbrush and fluoride toothpaste', why: brush.how, seconds: brush.seconds }
  const am: Step[] = [cleanser]
  if (iced.seconds) am.push({ id: 'ice', title: 'Optional quick ice', product: 'an ice cube in a thin cloth', why: `${iced.how} ${iced.skipIf}`, seconds: iced.seconds })
  am.push(
    moisturiser,
    { id: 'sunscreen', title: 'Sunscreen', product: sunscreenType(a), why: `${AMOUNT} ${REAPPLY}` },
    teeth,
  )
  const pm: Step[] = [{ ...cleanser, why: 'Get the day and your sunscreen off.' }]
  if (t) pm.push({ id: 'target', title: t.title, product: t.product, why: t.why })
  pm.push(moisturiser, teeth)
  return { am, pm, ice: iced, brush }
}

function shelf(reading: Reading, a: Answers, lip: string): ShelfItem[] {
  const t = target(a)
  const curly = a.hairTexture === 'curly' || a.hairTexture === 'coily'
  const items: ShelfItem[] = [
    { id: 'cleanser', kind: 'cleanser', title: CLEANSER[a.skinType], lookFor: ['gentle', a.skinType === 'sensitive' ? 'fragrance-free' : 'leaves skin comfortable'], skip: ['harsh scrubs', 'that squeaky tight feeling'], why: `Kind to ${a.skinType} skin.` },
    { id: 'moisturiser', kind: 'moisturiser', title: MOISTURISER[a.skinType], lookFor: ['glycerin or ceramides', 'non-comedogenic'], skip: [a.skinType === 'oily' ? 'heavy oils' : 'strong fragrance'], why: `The right weight for your ${a.skinType} skin.` },
    { id: 'sunscreen', kind: 'sunscreen', title: sunscreenType(a), lookFor: ['broad-spectrum', a.sun === 'lots-of-sun' ? 'SPF 50' : 'SPF 30 or higher', reading.depth === 'deep' ? 'sheer or tinted, no ashy finish' : 'a finish you enjoy wearing'], skip: ['anything under SPF 30'], why: a.sun === 'mostly-indoors' ? 'Even indoor days include windows and errands.' : 'You get real sun, so this is the one to keep topped up.' },
  ]
  if (t) items.push({ id: 'target', kind: 'treatment', title: t.product, lookFor: t.lookFor, skip: t.skip, why: t.why })
  items.push(
    { id: 'lip', kind: 'lip', title: `a lip colour in ${lip.toLowerCase()}`, lookFor: ['a shade close to it', 'a comfy formula', 'SPF 30 balm underneath'], skip: ['shades from your avoid list'], why: `It sits right in your ${seasonName(reading.season)} colours.` },
    { id: 'hair', kind: 'hair', title: curly ? 'a leave-in conditioner' : a.hairTexture === 'wavy' ? 'a light curl cream' : 'a heat protectant spray', lookFor: curly ? ['slip for detangling', 'moisture'] : ['lightweight', 'no crunch'], skip: ['heavy residue'], why: `Your ${a.hairTexture} hair will thank you.` },
    { id: 'toothbrush', kind: 'tool', title: 'a soft-bristled toothbrush with fluoride toothpaste', lookFor: ['soft bristles', 'fluoride', 'a two-minute timer'], skip: ['hard bristles'], why: 'Your smile is part of the look. Swap the brush every three to four months.' },
    { id: 'comb', kind: 'tool', title: curly || a.hairTexture === 'wavy' ? 'a wide-tooth comb' : 'a gentle detangling brush', lookFor: ['smooth edges', 'flexes instead of tugging'], skip: ['snagging seams'], why: `Made for ${a.hairTexture}, ${a.hairLength} hair.` },
  )
  return items
}

export function buildGuide(reading: Reading, a: Answers): Guide {
  const s = season(reading.season)
  return {
    season: reading.season,
    seasonName: seasonName(reading.season),
    tagline: s.tagline,
    palette: s.palette,
    hair: {
      cuts: CUTS[reading.faceShape.shape].map((c) => ({
        name: c[a.hairLength === 'short' ? 0 : a.hairLength === 'medium' ? 1 : 2],
        why: `${c[3]} ${TEXTURE_NOTE[a.hairTexture]}`,
      })),
      skip: SKIP[a.hairTexture][a.hairLength],
      colours: s.hairColours,
      tip: `${HAIR_TIP[a.hairTexture]} ${VIBE_STYLE[a.vibe]}`,
    },
    routine: routine(a),
    shelf: shelf(reading, a, s.palette.lips[0]!.name),
  }
}
