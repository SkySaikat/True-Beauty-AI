// The photo diary: one aligned picture per local day, in IndexedDB on this device. Never uploaded, never logged.
// Only the picture and its date are stored; face landmarks are used to line it up and then dropped.

export type Entry = { day: string; image: string } // day: local YYYY-MM-DD; image: JPEG data URL

export const WIDTH = 768
export const HEIGHT = 960
/** Where the middle of each eye lands in every stored picture. */
export const EYES = [{ x: 284, y: 403 }, { x: 484, y: 403 }] as const

type Point = { x: number; y: number }

export function dayKey(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** The canvas setTransform() that puts the two eyes (pixels, picture-left first) on EYES: a turn, a scale and a move. */
export function eyeTransform(left: Point, right: Point): [number, number, number, number, number, number] {
  const dx = right.x - left.x, dy = right.y - left.y
  const k = (EYES[1].x - EYES[0].x) / (dx * dx + dy * dy)
  const a = k * dx, b = -k * dy
  return [a, b, -b, a, EYES[0].x - (a * left.x - b * left.y), EYES[0].y - (b * left.x + a * left.y)]
}

/** Adds or replaces that day's photo. The diary is capped at the first photo plus the latest 24. */
export function withPhoto(entries: Entry[], entry: Entry): Entry[] {
  const all = [...entries.filter((e) => e.day !== entry.day), entry].sort((a, b) => a.day.localeCompare(b.day))
  return all.length > 25 ? [all[0]!, ...all.slice(-24)] : all
}

const DB = 'tb.diary'

/**
 * Reads the list and writes back what `change` returns, in one transaction so two tabs cannot lose each other's photos.
 * The list is null until the diary has been started. Resolves false when this browser will not keep it (blocked or full).
 */
export function updateDiary(change: (entries: Entry[] | null) => Entry[] | null): Promise<Entry[] | null | false> {
  return new Promise((resolve) => {
    const open = indexedDB.open(DB, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('diary')
    open.onerror = () => resolve(false)
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('diary', 'readwrite')
        const store = tx.objectStore('diary')
        const read = store.get('entries')
        let next: Entry[] | null = null
        read.onsuccess = () => {
          const before = (read.result as Entry[] | undefined) ?? null
          next = change(before)
          if (next && next !== before) store.put(next, 'entries')
        }
        tx.oncomplete = () => resolve(next)
        tx.onabort = () => resolve(false)
      } catch {
        resolve(false)
      }
      db.close() // waits for the transaction; an open connection would block clearDiary
    }
  // indexedDB itself can throw where storage is blocked
  }).catch(() => false) as Promise<Entry[] | null | false>
}

/** Forgets every diary photo. Called when the person deletes everything. */
export function clearDiary(): Promise<void> {
  return new Promise<void>((resolve) => {
    const gone = indexedDB.deleteDatabase(DB)
    gone.onsuccess = gone.onerror = () => resolve()
  }).catch(() => {})
}
