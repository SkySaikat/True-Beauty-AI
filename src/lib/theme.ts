export type Theme = 'day' | 'night'
const KEY = 'tb.theme'

/** Three designs to compare. 'paper' is the first one and needs no attribute. */
export const DESIGNS = ['paper', 'studio', 'gloss'] as const
export type Design = (typeof DESIGNS)[number]
const DESIGN_KEY = 'tb.design'

export const currentDesign = (): Design => DESIGNS.find((d) => d === document.documentElement.dataset.design) ?? 'paper'

export function setDesign(design: Design) {
  if (design === 'paper') delete document.documentElement.dataset.design
  else document.documentElement.dataset.design = design
  try {
    localStorage.setItem(DESIGN_KEY, design)
  } catch {
    // private browsing: the choice lasts for this visit only
  }
}

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'night' ? 'night' : 'day')

export function initTheme() {
  const saved = readSaved()
  document.documentElement.dataset.theme =
    saved ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day')
  try {
    const design = DESIGNS.find((d) => d === localStorage.getItem(DESIGN_KEY))
    if (design && design !== 'paper') document.documentElement.dataset.design = design
  } catch {
    // private browsing: the first design
  }
}

/** Switches theme. The new theme spreads in a circle from the point that was tapped. */
export function toggleTheme(x: number, y: number): Theme {
  const next: Theme = currentTheme() === 'night' ? 'day' : 'night'
  const apply = () => {
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // private browsing: the choice lasts for this visit only
    }
  }
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply()
    return next
  }
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document
    .startViewTransition(apply)
    .ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => {})
  return next
}

let screenChange = 0

/** Cross-fades from one screen to the next. Without view transitions, or with reduced motion, it just changes. */
export function transitionScreen(apply: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  const root = document.documentElement
  const mine = ++screenChange
  // the panel is only named while a screen changes, so the theme's circle still covers the whole page
  root.dataset.vt = 'screen'
  const done = () => {
    if (mine === screenChange) delete root.dataset.vt
  }
  const transition = document.startViewTransition(apply)
  transition.ready.catch(() => {})
  transition.finished.then(done, done)
}

function readSaved(): Theme | null {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'day' || saved === 'night' ? saved : null
  } catch {
    return null
  }
}
