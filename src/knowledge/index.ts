import type { Answers, FaceShape } from '../types'
import hairJson from './hair.json'
import skinJson from './skin.json'
import styleJson from './style.json'

// The researched datasets. Every concern carries its own sources in the JSON; the app shows the advice, not the links.
type Ingredient = { name: string; does: string; strength: string; howOften: string; caution: string }
export type Product = {
  slot: string
  type: string
  lookFor: string[]
  skip: string[]
  how: string
  when?: 'am' | 'pm' | 'both' | 'weekly'
  bySkinType?: Partial<Record<Answers['skinType'], string>>
  byTexture?: Partial<Record<Answers['hairTexture'], string>>
}
export type Concern = {
  id: string
  name: string
  why: string
  do: string[]
  avoid: string[]
  ingredients: Ingredient[]
  products: Product[]
  ifSensitive?: string
  expect: string
  seeAPro: string
}
type Cut = { id: string; for: Answers['styles']; name: string; why: string; lengths: Answers['hairLength'][]; textures: Answers['hairTexture'][]; describe: string }
type Wear = { wear: string; skip: string }

export const skin = skinJson as unknown as {
  basics: {
    cleanse: { how: string; howOften: string }
    moisturise: { how: string }
    sunscreen: { spf: string; amount: string; reapply: string; byExposure: Record<Answers['sun'], string> }
    ice: { seconds: number; how: string; skipIf: string }
    patchTest: string
  }
  concerns: Concern[]
  conflicts: { a: string; b: string; why: string; rule: string }[]
}

export const hair = hairJson as unknown as {
  basics: { wash: string; condition: string; heat: string; brush: string }
  byTexture: Record<Answers['hairTexture'], { washEvery: string; detangle: string; dry: string; use: string[]; avoid: string[]; tip: string }>
  concerns: Concern[]
}

export const style = styleJson as unknown as {
  shapes: Record<FaceShape, {
    oneLine: string; goal: string; haircuts: Cut[]; avoidCut: string; parting: string; fringe: string
    facialHair: string; glasses: Wear; necklines: Wear; earrings: string; makeup: string
  }>
}
