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
}

export type AnalysisResult =
  | { kind: 'ok'; reading: Reading; mesh: Pt[] } // mesh: 478 normalised landmarks, memory only
  | { kind: 'no-face' }
  | { kind: 'many-faces' }
  | { kind: 'poor-photo'; reason: string } // reason is ready to show to the person

export type LiveHint = 'come-closer' | 'move-back' | 'centre' | 'more-light' | 'hold-level'
/** One camera frame. hint is null when the face is well placed. */
export type LiveFrame = { mesh: Pt[]; hint: LiveHint | null }

export type Answers = {
  skinType: 'oily' | 'dry' | 'combination' | 'normal' | 'sensitive'
  concern: 'breakouts' | 'dullness' | 'dryness' | 'dark-circles' | 'texture' | 'none'
  hairTexture: 'straight' | 'wavy' | 'curly' | 'coily'
  hairLength: 'short' | 'medium' | 'long'
  vibe: 'professional' | 'trendy' | 'classic' | 'bold' | 'soft'
  sun: 'mostly-indoors' | 'some-sun' | 'lots-of-sun'
}

export type Question = {
  id: keyof Answers
  ask: string // in the bestie's voice
  options: { value: string; label: string }[]
}

export type Colour = { name: string; hex: string; wear: string }
export type Step = { id: string; title: string; product: string; why: string; seconds?: number }
export type ShelfItem = {
  id: string
  kind: 'cleanser' | 'moisturiser' | 'sunscreen' | 'treatment' | 'lip' | 'hair' | 'tool'
  title: string // a product TYPE, never a brand
  lookFor: string[]
  skip: string[]
  why: string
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
  hair: { cuts: { name: string; why: string }[]; skip: string; colours: Colour[]; tip: string }
  routine: {
    am: Step[]
    pm: Step[]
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

export type BestieReply = { text: string; topic?: 'colours' | 'hair' | 'routine' | 'shelf' | 'occasion' }
export type BestieContext = { reading: Reading; answers: Answers; guide: Guide }
