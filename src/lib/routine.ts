import data from '../knowledge/clashes.json'
import type { Step } from '../types'

// Which steps are ticked, and the streak. Everything stays on this device. Days are the person's own local days.

const KEY = 'true-beauty-routine'

export type Part = 'am' | 'pm' | 'weekly'
type Day = { am: string[]; pm: string[]; full: boolean } // full: a whole morning or night was done
export type Log = { days: Record<string, Day>; week: { of: string; ids: string[] } }
type Steps = Record<Part, Step[]>

const pad = (n: number) => String(n).padStart(2, '0')
/** The local date `back` days before `now`. Calendar arithmetic, so a clock change cannot skip or repeat a day. */
export function dayKey(now: Date, back = 0) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const weekKey = (now: Date) => dayKey(now, (now.getDay() + 6) % 7) // its Monday
/** A night routine done after midnight belongs to the evening before: until 4am it is still last night. */
const partKey = (part: Part, now: Date) => dayKey(now, part === 'pm' && now.getHours() < 4 ? 1 : 0)

/** Steps that are not for every day can be ticked but are never owed: the ice, and the strong night product, which many plans use every other night.
    Owing it would reward using it too often. */
export const owed = (steps: Step[]) => steps.filter((s) => s.id !== 'ice' && s.id !== 'target')

export function ticked(log: Log, part: Part, now: Date): string[] {
  if (part === 'weekly') return log.week.of === weekKey(now) ? log.week.ids : []
  return log.days[partKey(part, now)]?.[part] ?? []
}

const complete = (ids: string[], steps: Step[]) => owed(steps).length > 0 && owed(steps).every((s) => ids.includes(s.id))

export function toggle(log: Log, routine: Steps, part: Part, id: string, now: Date): Log {
  const had = ticked(log, part, now)
  const ids = had.includes(id) ? had.filter((x) => x !== id) : [...had, id]
  if (part === 'weekly') return { ...log, week: { of: weekKey(now), ids } }
  const key = partKey(part, now)
  const day = { am: [], pm: [], ...log.days[key], [part]: ids }
  return { ...log, days: { ...log.days, [key]: { ...day, full: complete(day.am, routine.am) || complete(day.pm, routine.pm) } } }
}

/** Full days in the current run. One missed day is forgiven, two in a row end it. Today is not a miss while it is still going. */
export function streak(log: Log, now: Date) {
  let count = 0
  for (let back = 0, missed = 0; missed < 2; back++) {
    if (log.days[dayKey(now, back)]?.full) {
      count++
      missed = 0
    } else if (back > 0) missed++
  }
  return count
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** What was saved, keeping whatever of it still makes sense. Never throws. */
export function loadLog(): Log {
  const log: Log = { days: {}, week: { of: '', ids: [] } }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { days?: Record<string, Partial<Day> | null>; week?: Partial<Log['week']> } | null
    for (const [key, day] of Object.entries(saved?.days ?? {}))
      log.days[key] = { am: strings(day?.am), pm: strings(day?.pm), full: day?.full === true }
    log.week = { of: String(saved?.week?.of ?? ''), ids: strings(saved?.week?.ids) }
  } catch {
    // unreadable or blocked storage: start clean
  }
  return log
}

export function saveLog(log: Log) {
  try {
    localStorage.setItem(KEY, JSON.stringify(log))
  } catch {
    // full or blocked storage: the ticks still work until the page closes
  }
}

/** Forgets every tick and the streak. Called when the person deletes everything. */
export function clearRoutine() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing was stored
  }
}

type Kind = keyof typeof data.rules
const kindOf = (step: Step) => (Object.keys(data.kinds) as Kind[]).find((k) => data.kinds[k].includes(step.product))

/** Warnings for things this routine really puts on the same night. The night's strong step is checked against the night wash and the weekly steps. */
export function clashes(routine: Steps): string[] {
  const strong = routine.pm.find((s) => s.id === 'target')
  const kind = strong && kindOf(strong)
  if (!kind) return []
  const rule = data.rules[kind]
  const acid = (s: Step) => kindOf(s) === 'acid'
  return [
    ...(routine.pm.some((s) => s.id === 'cleanse' && acid(s)) ? [rule.wash] : []),
    ...(routine.weekly.some(acid) ? [rule.weekly] : []),
  ]
}
