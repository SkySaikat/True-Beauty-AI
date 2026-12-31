// The shapes that pass between the face reading, the advice engine and the screens.

export type Pt = { x: number; y: number }
export type Swatch = { hex: string; lab: [number, number, number] }

export type FaceShape = 'oval' | 'round' | 'square' | 'heart' | 'oblong' | 'diamond'
export type Undertone = 'warm' | 'neutral' | 'cool' | 'olive'
export type Depth = 'light' | 'medium' | 'deep'
export type Contrast = 'low' | 'medium' | 'high'
export type SeasonId =
  | 'light-spring' | 'warm-spring' | 'clear-spring'
  | 'light-summer' | 'cool-summer' | 'soft-summer'
  | 'soft-autumn' | 'warm-autumn' | 'deep-autumn'
  | 'deep-winter' | 'cool-winter' | 'clear-winter'

export type ZoneId = 'forehead' | 'nose' | 'left-cheek' | 'right-cheek' | 'chin' | 'under-eyes' | 'hair'
/** A rectangle in the photo, normalised 0..1. Coarse on purpose: it marks an area, it does not describe a face. */
export type Box = { x: number; y: number; w: number; h: number }

/** Something visible in the photo that points at a skin or hair need. The photo suggests; the person confirms. */
export type SignalId =
  | 'shine' | 'redness' | 'under-eye-shadow' | 'texture' | 'spots' | 'uneven-tone' // skin
  | 'frizz' | 'greys' // hair
export type Signal = {
  id: SignalId
  level: 'none' | 'some' | 'clear'
  confidence: number // 0..1: how far the light and sharpness of this photo let it be trusted
  zones: ZoneId[] // where it showed
  value: number // the raw measure, for tuning
}

/** What was measured from one photo. Holds no landmarks: face geometry is never stored. */
export type Reading = {
  faceShape: {
    shape: FaceShape
    confidence: number // 0..1
    ratios: { lengthToWidth: number; foreheadToCheek: number; jawToCheek: number }
  }
  skin: Swatch // corrected for the colour of the light when the eye whites were readable
  hair: Swatch | null // null when the hair fell outside the photo
  eyes: Swatch
  undertone: Undertone
  undertoneConfidence: number // 0..1
  depth: Depth
  contrast: Contrast
  season: SeasonId
  whiteBalanced: boolean
  /** Where pixels were read, normalised 0..1 in the photo. Used to show the scan. */
  samplePoints: { skin: Pt[]; hair: Pt[]; eyes: Pt[] }
  signals: Signal[]
  zones: Partial<Record<ZoneId, Box>>
  /** Answers the photo suggests, offered as a first choice the person can change. Only confident guesses appear. */
  guesses: Partial<Pick<Answers, 'skinType' | 'hairLength' | 'hairTexture' | 'hairVolume'>>
}

export type AnalysisResult =
  | { kind: 'ok'; reading: Reading; mesh: Pt[] } // mesh: 478 normalised landmarks, memory only
  | { kind: 'no-face' }
  | { kind: 'many-faces' }
  | { kind: 'poor-photo'; reason: string } // reason is ready to show to the person

export type LiveHint = 'come-closer' | 'move-back' | 'centre' | 'more-light' | 'hold-level'
/** One camera frame. hint is null when the face is well placed. */
export type LiveFrame = { mesh: Pt[]; hint: LiveHint | null }

export type SkinConcernId =
  | 'breakouts' | 'blackheads-pores' | 'dullness' | 'dryness' | 'redness'
  | 'dark-spots' | 'dark-circles' | 'texture' | 'fine-lines'
export type HairConcernId =
  | 'frizz' | 'breakage' | 'low-volume' | 'thinning' | 'dandruff' | 'oily-scalp' | 'dry-ends' | 'greys'

export type Answers = {
  skinType: 'oily' | 'dry' | 'combination' | 'normal'
  sensitive: 'yes' | 'a-little' | 'no'
  skinConcerns: SkinConcernId[] // empty means "nothing, just maintain"
  sun: 'mostly-indoors' | 'some-sun' | 'lots-of-sun'
  hairTexture: 'straight' | 'wavy' | 'curly' | 'coily'
  hairLength: 'short' | 'medium' | 'long'
  hairVolume: 'fine' | 'medium' | 'thick'
  hairConcerns: HairConcernId[]
  scalp: 'oily' | 'dry-flaky' | 'balanced'
  styles: 'feminine' | 'masculine' | 'any' // which haircuts and outfits to show
  vibe: 'professional' | 'trendy' | 'classic' | 'bold' | 'soft'
}

export type Question = {
  id: keyof Answers
  ask: string // plain words: someone who has never read a beauty blog can answer it
  help?: string // how to tell
  multi?: boolean // several options can be chosen; the answer is an array
  unsure?: string // the answer taken for "I'm not sure" when the photo gives no guess
  options: { value: string; label: string; hint?: string }[]
}

export type Colour = { name: string; hex: string; wear: string }
export type Step = { id: string; title: string; product: string; why: string; seconds?: number }
export type ShelfItem = {
  id: string
  kind:
    | 'cleanser' | 'moisturiser' | 'sunscreen' | 'serum' | 'exfoliant' | 'eye' | 'mask' | 'lip'
    | 'shampoo' | 'conditioner' | 'scalp' | 'styling' | 'tool'
  title: string // a product TYPE, never a brand
  lookFor: string[]
  skip: string[]
  why: string
  how?: string // how and how often to use it
}

/** One thing the bestie noticed or was told, with what to do about it. The heart of the plan. */
export type Finding = {
  id: string
  area: 'skin' | 'hair'
  title: string // "Your T-zone is shiny"
  saw: string // what in the photo or the answers led here
  source: 'photo' | 'you' | 'both'
  because: string // why it happens, one or two plain sentences
  todo: string[] // what to do, most important first
  avoid: string[]
  actives: { name: string; does: string; how: string }[] // ingredients to look for, with strength and how often
  products: ShelfItem[]
  zones: ZoneId[]
  expect: string // what changes and how soon
  seeAPro?: string // when this is a job for a dermatologist
}

/** Style advice that names its reason: "Because your face is oval, ..." */
export type BasedOn = {
  topic: 'haircut' | 'glasses' | 'neckline' | 'jewellery' | 'brows' | 'facial-hair' | 'makeup' | 'colour'
  because: string
  advice: string
}

/** A look that can be rendered on the person's own photo by an image model. */
export type Look = {
  id: string
  kind: 'hair' | 'outfit'
  name: string
  why: string // cites face shape, texture, length and volume
  prompt: string // the full instruction for the image model, built from everything known
}

export type Guide = {
  season: SeasonId
  seasonName: string
  tagline: string
  palette: {
    best: Colour[]
    neutrals: Colour[]
    accents: Colour[]
    avoid: Colour[]
    metal: string
    lips: Colour[]
    blush: Colour
  }
  hair: {
    cuts: { name: string; why: string }[]
    skip: string
    colours: Colour[]
    tip: string
    care: { washEvery: string; detangle: string; dry: string; use: string[]; avoid: string[] }
  }
  oneAtATime: string // how to bring in new products safely
  findings: Finding[] // most important first
  basedOn: BasedOn[]
  looks: Look[]
  routine: {
    am: Step[]
    pm: Step[]
    weekly: Step[]
    ice: { seconds: number; how: string; skipIf: string }
    brush: { seconds: number; how: string }
  }
  shelf: ShelfItem[]
}

export type OccasionId = 'date' | 'interview' | 'night-out' | 'wedding-guest' | 'photo-day' | 'everyday'
export type OccasionPlan = {
  id: OccasionId
  title: string
  headline: string
  hair: string
  colours: Colour[]
  face: string[]
  timeline: { when: string; todo: string }[]
}

/** `loose`: only a broad word matched ("hair", "colour"), so this is a fallback and the question may be about something else. */
export type BestieReply = { text: string; topic?: 'colours' | 'hair' | 'routine' | 'shelf' | 'occasion'; loose?: true }
/** Colours painted on the person's own photo, on the device. */
export type Makeup = { lip?: string; blush?: string }
/** Putting a colour on the photo: the face has to be found first, which needs the face reader to load. */
export type Wearing = 'done' | 'busy' | 'failed'
export type BestieContext = { reading: Reading; answers: Answers; guide: Guide }
