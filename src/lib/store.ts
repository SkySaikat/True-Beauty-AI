import { answered } from '../advice'
import type { Answers, Reading } from '../types'
import { clearDiary } from './diary'
import { clearRoutine } from './routine'

/** Everything the app remembers. It lives on this device only. */
export type Saved = { photo: string; reading: Reading; answers: Answers; mirrored?: boolean; made?: string } // made: the local day the photo was taken
const KEY = 'tb.v2' // v2: the reading carries signals and the answers carry concerns

export function loadSaved(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    // an incomplete plan would crash the guide on every visit, so it is dropped and the person starts again
    return saved?.reading?.signals && answered(saved.answers) && typeof saved.photo === 'string' ? (saved as Saved) : null
  } catch {
    return null
  }
}

export function save(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    // storage full or blocked: the guide still works for this visit
  }
}

export function forget() {
  clearDiary()
  clearRoutine()
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing was stored
  }
}
