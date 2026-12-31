import type { Finding, ZoneId } from '../types'

const CHEEKS: ZoneId[] = ['left-cheek', 'right-cheek']
const USUAL: Partial<Record<string, ZoneId[]>> = {
  breakouts: ['forehead', 'chin'],
  'blackheads-pores': ['nose'],
  dullness: CHEEKS,
  dryness: CHEEKS,
  redness: CHEEKS,
  'dark-spots': CHEEKS,
  'dark-circles': ['under-eyes'],
  texture: CHEEKS,
  'fine-lines': ['forehead'],
  sensitivity: CHEEKS,
  oiliness: ['forehead', 'nose'],
  combination: ['forehead', 'nose'],
}

/** Where to look while a finding is read: where the photo showed it, or, when only the person said so, where it usually sits. */
export const lookAt = (f: Finding): ZoneId[] => (f.zones.length ? f.zones : f.area === 'hair' ? ['hair'] : (USUAL[f.id] ?? []))
