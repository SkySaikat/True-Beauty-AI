import { hair as HAIR, skin as SKIN, style as STYLE, type Concern, type Product } from '../knowledge'
import type { Answers, BasedOn, Finding, Guide, Look, Reading, ShelfItem, Signal, SignalId, Step, ZoneId } from '../types'
import { season, seasonName } from './palettes'

// Source: American Dental Association (brush twice a day for two minutes, fluoride, soft bristles).
export const BRUSH_SECONDS = 120
const brush = {
  seconds: BRUSH_SECONDS,
  how: 'Teeth: two minutes, twice a day, soft brush, fluoride toothpaste, gentle pressure. About 30 seconds per corner of your mouth.',
}

/** A photo signal counts only when the light and sharpness let it be trusted this far. */
export const MIN_CONFIDENCE = 0.45

// The bestie's name for each concern. The dataset's own names are clinical.
const TITLE: Record<string, string> = {
  sensitivity: 'Sensitive skin',
  breakouts: 'Breakouts',
  redness: 'Redness',
  'dark-spots': 'Dark marks',
  dryness: 'Dry skin',
  oiliness: 'Oily skin',
  combination: 'Oily forehead and nose',
  'blackheads-pores': 'Blackheads and large pores',
  texture: 'Rough or bumpy skin',
  dullness: 'Dull skin',
  'dark-circles': 'Dark under-eyes',
  'fine-lines': 'Fine lines',
  dandruff: 'Dandruff',
  thinning: 'Thinning hair',
  breakage: 'Breakage',
  'oily-scalp': 'Oily scalp',
  frizz: 'Frizz',
  'dry-ends': 'Dry ends',
  'low-volume': 'Flat hair',
  greys: 'Grey hair',
}
// Most important first: what stings or spreads comes before what is only cosmetic. The lead's own ordering.
const ORDER = Object.keys(TITLE)

/** Which photo signals back up which concern. */
export const SEEN_IN: Record<string, SignalId[]> = {
  oiliness: ['shine'],
  combination: ['shine'],
  redness: ['redness'],
  'dark-circles': ['under-eye-shadow'],
  texture: ['texture'],
  breakouts: ['spots'],
  'dark-spots': ['spots', 'uneven-tone'],
  frizz: ['frizz'],
  greys: ['greys'],
}

const ZONE_WORD: Record<ZoneId, string> = {
  forehead: 'forehead', nose: 'nose', 'left-cheek': 'cheeks', 'right-cheek': 'cheeks', chin: 'chin', 'under-eyes': 'under-eyes', hair: 'hair',
}
const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)
export const zoneWords = (zones: ZoneId[]) => list([...new Set(zones.map((z) => ZONE_WORD[z]))])
const lower = (text: string) => text.replace(/^./, (c) => c.toLowerCase())

export const seen = (r: Reading, key: string): Signal | undefined =>
  (SEEN_IN[key] ?? [])
    .map((id) => r.signals.find((s) => s.id === id))
    .find((s) => s && s.level !== 'none' && s.confidence >= MIN_CONFIDENCE)

const KINDS = ['cleanser', 'moisturiser', 'sunscreen', 'serum', 'exfoliant', 'eye', 'mask', 'lip', 'shampoo', 'conditioner', 'scalp', 'styling', 'tool'] as const
/** The dataset's slot as a shelf kind. Unknown slots are caught by the dataset test, not here. */
export const kindOf = (slot: string): ShelfItem['kind'] =>
  slot === 'moisturizer' ? 'moisturiser' : ((KINDS as readonly string[]).includes(slot) ? slot : 'serum') as ShelfItem['kind']

type Pick = { finding: Finding; product: Product; item: ShelfItem }

function concerns(a: Answers): { skin: Concern[]; hair: Concern[] } {
  const type = ({ oily: 'oiliness', dry: 'dryness', combination: 'combination', normal: '' } as const)[a.skinType]
  const scalp = ({ oily: 'oily-scalp', 'dry-flaky': 'dandruff', balanced: '' } as const)[a.scalp]
  const skin = new Set<string>([a.sensitive === 'yes' ? 'sensitivity' : '', type, ...a.skinConcerns])
  const hair = new Set<string>([...a.hairConcerns, scalp, a.hairVolume === 'fine' ? 'low-volume' : ''])
  const pick = (ids: Set<string>, from: Concern[]) =>
    ORDER.filter((id) => ids.has(id)).flatMap((id) => from.find((c) => c.id === id) ?? [])
  return { skin: pick(skin, SKIN.concerns), hair: pick(hair, HAIR.concerns) }
}

function finding(area: Finding['area'], c: Concern, r: Reading, a: Answers): { finding: Finding; picks: Pick[] } {
  const signal = seen(r, c.id)
  const zones = signal?.zones ?? []
  const where = !zones.length ? 'in your photo' : zones.every((z) => z === 'hair') ? 'in your hair' : `on your ${zoneWords(zones)}`
  const title = TITLE[c.id] ?? c.name
  const f: Finding = {
    id: c.id,
    area,
    title,
    source: signal ? 'both' : 'you',
    saw: signal
      ? `I can see it ${where}, and you told me the same.`
      : 'You told me about this one. One photo can’t show it, so I’m going on your word.',
    because: c.why,
    todo: [...c.do.slice(0, 5), ...(area === 'skin' && a.sensitive !== 'no' && c.ifSensitive && c.id !== 'sensitivity' ? [`Because your skin is easily upset: ${lower(c.ifSensitive)}`] : [])],
    avoid: c.avoid,
    actives: c.ingredients.map((i) => ({
      name: i.name,
      does: i.does,
      how: [i.strength === 'any' ? '' : `Usual strength: ${i.strength}.`, `${i.howOften}.`, i.caution].filter(Boolean).join(' ').replace(/\.\./g, '.'),
    })),
    products: [],
    zones,
    expect: c.expect,
    seeAPro: c.seeAPro,
  }
  const picks = c.products.map((product, i): Pick => ({
    finding: f,
    product,
    item: {
      id: `${c.id}-${i}`,
      kind: kindOf(product.slot),
      title: product.type,
      lookFor: product.lookFor,
      skip: product.skip,
      why: `For ${lower(title)}.`,
      how: [product.how, product.bySkinType?.[a.skinType], product.byTexture?.[a.hairTexture]].filter(Boolean).join(' '),
    },
  }))
  // the three basics are chosen once for the whole face, so a finding lists only what is special to it
  f.products = picks.filter((p) => !BASICS.includes(p.item.kind)).map((p) => p.item)
  return { finding: f, picks }
}

const BASICS: ShelfItem['kind'][] = ['cleanser', 'moisturiser', 'sunscreen']
// What a face with nothing to fix still needs. The lead's own wording; the method comes from the dataset's basics.
const PLAIN: Record<'cleanser' | 'moisturiser' | 'sunscreen', Pick['item']> = {
  cleanser: { id: 'cleanser', kind: 'cleanser', title: 'Gentle cleanser', lookFor: ['gentle', 'fragrance-free'], skip: ['harsh scrubs', 'that squeaky tight feeling'], why: 'Clean without feeling tight.', how: `${SKIN.basics.cleanse.how} ${SKIN.basics.cleanse.howOften}` },
  moisturiser: { id: 'moisturiser', kind: 'moisturiser', title: 'Light lotion moisturiser', lookFor: ['glycerin or ceramides', 'non-comedogenic'], skip: ['strong fragrance'], why: 'Keeps your skin comfortable.', how: SKIN.basics.moisturise.how },
  sunscreen: { id: 'sunscreen', kind: 'sunscreen', title: 'Broad-spectrum sunscreen', lookFor: ['broad-spectrum', 'SPF 30 or higher'], skip: ['anything under SPF 30'], why: 'The one product that does the most.', how: SKIN.basics.sunscreen.spf },
}

const stepOf = (id: string, title: string, item: ShelfItem, why = item.how ?? item.why): Step => ({ id, title, product: item.title, why })

const VIBE_STYLE: Record<Answers['vibe'], string> = {
  professional: 'For your polished vibe, a clean parting does a lot.',
  trendy: 'For your trendy vibe, play with a clip or a new parting.',
  classic: 'For your classic vibe, keep it smooth and simple.',
  bold: 'For your bold vibe, go for volume.',
  soft: 'For your soft vibe, leave a few loose pieces.',
}
const VOLUME: Record<Answers['hairVolume'], string> = { fine: 'fine', medium: 'medium in volume', thick: 'thick' }
// How to dress to your contrast. The lead's own wording, not from a source.
const CONTRAST: Record<Reading['contrast'], string> = {
  high: 'Wear contrast back: dark with light, or one strong colour. Washed-out outfits fade next to you.',
  medium: 'Pair a mid-tone with one piece that is clearly lighter or darker.',
  low: 'Stay close in tone from top to bottom. Hard black and white can take over.',
}

function cuts(r: Reading, a: Answers) {
  const all = STYLE.shapes[r.faceShape.shape].haircuts.filter((c) => a.styles === 'any' || c.for === 'any' || c.for === a.styles)
  const length = (c: (typeof all)[number]) => c.lengths.includes(a.hairLength)
  const texture = (c: (typeof all)[number]) => c.textures.includes(a.hairTexture)
  // best fits first, then the nearest misses, so there are always three
  return [...new Set([...all.filter((c) => length(c) && texture(c)), ...all.filter(length), ...all.filter(texture), ...all])].slice(0, 3)
}

// The main piece for each occasion, and which of the person's best colours it comes in. Everyday dress conventions, not researched data.
const OUTFITS: { id: string; name: string; feminine: string; masculine: string; best: number }[] = [
  { id: 'everyday', name: 'Everyday', feminine: 'a relaxed crew-neck knit top with straight-leg jeans', masculine: 'a plain crew-neck T-shirt under an open overshirt, with dark jeans', best: 2 },
  { id: 'work', name: 'Work', feminine: 'a tailored blazer over a fine knit top', masculine: 'an unstructured blazer over an Oxford shirt, with no tie', best: 3 },
  { id: 'date', name: 'Date night', feminine: 'a wrap dress', masculine: 'a fine-knit polo shirt under a dark bomber jacket', best: 1 },
  { id: 'wedding', name: 'Wedding guest', feminine: 'a midi dress with a defined waist', masculine: 'a two-piece suit with a white shirt and a tie', best: 0 },
]

function outfits(r: Reading, a: Answers, best: { name: string; hex: string }[]): Look[] {
  const sides = a.styles === 'any' ? (['feminine', 'masculine'] as const) : [a.styles]
  return OUTFITS.flatMap((o) =>
    sides.map((side) => {
      const colour = best[o.best]!
      const piece = `${o[side]}, the main piece in ${lower(colour.name)}`
      return {
        id: `outfit-${o.id}-${side}`,
        kind: 'outfit' as const,
        name: `${o.name}: ${o[side].replace(/^an? /, '')}`,
        why: `${colour.name} is one of your best ${seasonName(r.season)} colours, so it should light up your face.${side === 'masculine' ? ` ${STYLE.shapes[r.faceShape.shape].necklines.wear}` : ''}`,
        prompt: `Edit this photo and keep the same person. Change only the clothing: ${piece} (close to ${colour.hex}). Show them from the waist up: if the photo is cropped higher, widen the frame downward to show the outfit, with the same build, the same pose and the same background. Do not change the face, hair, skin tone, skin texture, expression, age, build, background or lighting. No retouching. Photorealistic.`,
      }
    }),
  )
}

function looks(r: Reading, a: Answers, chosen: ReturnType<typeof cuts>, colour: { name: string; hex: string } | undefined): Look[] {
  const hairNow = `Their hair is ${a.hairTexture}, ${VOLUME[a.hairVolume]} and ${a.hairLength} right now, so keep the result believable for that hair.`
  const keep = 'Do not change the face, skin tone, skin texture, expression, age, clothing, background or lighting. No retouching. Photorealistic.'
  const made: Look[] = chosen.map((cut) => ({
    id: cut.id,
    kind: 'hair',
    name: cut.name,
    why: `${cut.why} It suits ${a.hairTexture} hair that is ${VOLUME[a.hairVolume]}.`,
    prompt: `Edit this photo and keep the same person. Change only the haircut: ${cut.name}. ${cut.describe} ${hairNow} Keep their natural hair colour. The cut is chosen for ${/^[aeiou]/.test(r.faceShape.shape) ? 'an' : 'a'} ${r.faceShape.shape} face. ${keep}`,
  }))
  if (colour)
    made.push({
      id: 'colour',
      kind: 'hair',
      name: `${colour.name} hair`,
      why: `This shade sits inside your ${seasonName(r.season)} colours, so it should flatter your skin instead of fighting it.`,
      prompt: `Edit this photo and keep the same person. Change only the hair colour, to ${lower(colour.name)} (close to ${colour.hex}), with natural variation from root to tip. Keep the haircut and length as they are. ${hairNow} ${keep}`,
    })
  return made
}

function basedOn(r: Reading, palette: Guide['palette']): BasedOn[] {
  const s = STYLE.shapes[r.faceShape.shape]
  const face = `Because your face is ${r.faceShape.shape}`
  const names = (colours: { name: string }[]) => list(colours.map((c) => lower(c.name)))
  return [
    { topic: 'haircut', because: face, advice: `${s.goal} ${s.parting} ${s.fringe}` },
    { topic: 'neckline', because: face, advice: `${s.necklines.wear} Skip: ${lower(s.necklines.skip)}` },
    { topic: 'glasses', because: face, advice: `${s.glasses.wear} Skip: ${lower(s.glasses.skip)}` },
    { topic: 'makeup', because: face, advice: s.makeup },
    { topic: 'facial-hair', because: face, advice: s.facialHair },
    { topic: 'jewellery', because: `Because your undertone is ${r.undertone}`, advice: `${palette.metal} sits best against your skin. ${s.earrings}` },
    { topic: 'colour', because: `Because your colouring reads ${seasonName(r.season)}`, advice: `Wear ${names(palette.best.slice(0, 3))} near your face. Keep ${names(palette.avoid)} away from it.` },
    { topic: 'colour', because: `Because the contrast between your hair, eyes and skin is ${r.contrast}`, advice: CONTRAST[r.contrast] },
  ]
}

export function buildGuide(reading: Reading, a: Answers): Guide {
  const s = season(reading.season)
  const chosen = concerns(a)
  const built = [...chosen.skin.map((c) => finding('skin', c, reading, a)), ...chosen.hair.map((c) => finding('hair', c, reading, a))]
  const picks = built.flatMap((b) => b.picks)
  const first = (kind: ShelfItem['kind'], when?: Product['when'][]) =>
    picks.find((p) => p.item.kind === kind && (!when || when.includes(p.product.when)))

  const cleanser = first('cleanser')?.item ?? PLAIN.cleanser
  const moisturiser = first('moisturiser')?.item ?? PLAIN.moisturiser
  const sun = SKIN.basics.sunscreen
  const sunscreen: ShelfItem = {
    ...(first('sunscreen')?.item ?? PLAIN.sunscreen),
    why: a.sun === 'mostly-indoors' ? 'Even indoor days include windows and errands.' : 'You get real sun, so this is the one to keep topped up.',
    how: `${sun.byExposure[a.sun]} ${sun.amount}`,
  }
  // one new active at a time: the most important finding goes first, the rest wait on their cards
  const actives: ShelfItem['kind'][] = ['serum', 'exfoliant', 'eye']
  const morning = picks.find((p) => actives.includes(p.item.kind) && p.product.when === 'am')
  const night = picks.find((p) => actives.includes(p.item.kind) && (p.product.when === 'pm' || p.product.when === 'both') && p !== morning)
  const weekly = picks.filter((p) => p.finding.area === 'skin' && p.product.when === 'weekly').slice(0, 2)

  const calm = a.sensitive === 'yes' || a.skinConcerns.includes('redness')
  const ice = calm
    ? { seconds: 0, how: 'No ice for you. A cool, damp cloth is plenty.', skipIf: SKIN.basics.ice.skipIf }
    : { seconds: SKIN.basics.ice.seconds, how: SKIN.basics.ice.how, skipIf: SKIN.basics.ice.skipIf }
  const teeth: Step = { id: 'brush', title: 'Brush your teeth', product: 'Soft toothbrush and fluoride toothpaste', why: brush.how, seconds: brush.seconds }
  const care = HAIR.byTexture[a.hairTexture]
  const shampoo = first('shampoo')?.item

  const am: Step[] = [stepOf('cleanse', 'Cleanse', cleanser)]
  if (ice.seconds) am.push({ id: 'ice', title: 'Optional quick ice', product: 'Ice cube in a thin cloth', why: ice.how, seconds: ice.seconds })
  if (morning) am.push(stepOf('target-am', morning.finding.title, morning.item))
  am.push(stepOf('moisturise', 'Moisturise', moisturiser), stepOf('sunscreen', 'Sunscreen', sunscreen), teeth)
  const pm: Step[] = [stepOf('cleanse', 'Cleanse', cleanser, 'Get the day and your sunscreen off.')]
  if (night) pm.push(stepOf('target', night.finding.title, night.item))
  pm.push(stepOf('moisturise', 'Moisturise', moisturiser), teeth)

  const shelf: ShelfItem[] = []
  const add = (item: ShelfItem | undefined) => {
    // one cleanser, one shampoo and so on; a second serum is fine if it is a different one
    const single = BASICS.includes(item?.kind ?? 'tool') || item?.kind === 'shampoo' || item?.kind === 'conditioner'
    if (item && !shelf.some((s) => (single ? s.kind === item.kind : s.title === item.title))) shelf.push(item)
  }
  for (const item of [cleanser, moisturiser, sunscreen, morning?.item, night?.item, ...picks.filter((p) => p.finding.area === 'skin').map((p) => p.item), ...picks.filter((p) => p.finding.area === 'hair').map((p) => p.item)]) add(item)
  add({ id: 'lip', kind: 'lip', title: `Lip colour in ${lower(s.palette.lips[0]!.name)}`, lookFor: ['a shade close to it', 'a comfy formula', 'SPF balm underneath'], skip: ['shades from your skip list'], why: `It sits right in your ${seasonName(reading.season)} colours.` })
  add({ id: 'toothbrush', kind: 'tool', title: 'Soft-bristled toothbrush and fluoride toothpaste', lookFor: ['soft bristles', 'fluoride', 'a two-minute timer'], skip: ['hard bristles'], why: 'Your smile is part of your face. Swap the brush every three to four months.' })

  const picked = cuts(reading, a)
  return {
    season: reading.season,
    seasonName: seasonName(reading.season),
    tagline: s.tagline,
    palette: s.palette,
    hair: {
      cuts: picked.map((c) => ({ name: c.name, why: c.why })),
      skip: STYLE.shapes[reading.faceShape.shape].avoidCut,
      colours: s.hairColours,
      tip: `${care.tip} ${VIBE_STYLE[a.vibe]}`,
      care: { washEvery: care.washEvery, detangle: care.detangle, dry: care.dry, use: care.use, avoid: care.avoid },
    },
    findings: built.map((b) => b.finding),
    basedOn: basedOn(reading, s.palette),
    looks: [...looks(reading, a, picked, s.hairColours[0]), ...outfits(reading, a, s.palette.best)],
    oneAtATime: SKIN.basics.patchTest,
    routine: {
      am,
      pm,
      weekly: [
        ...weekly.map((p) => stepOf(p.item.id, p.finding.title, p.item)),
        { id: 'wash-day', title: 'Wash day', product: shampoo?.title ?? 'Your usual shampoo and conditioner', why: `${care.washEvery} ${shampoo?.how ?? HAIR.basics.wash}` },
      ],
      ice,
      brush,
    },
    shelf,
  }
}
