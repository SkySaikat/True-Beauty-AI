export type Theme = 'day' | 'night'
const KEY = 'tb.theme'

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'night' ? 'night' : 'day')

export function initTheme() {
  const saved = readSaved()
  document.documentElement.dataset.theme =
    saved ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day')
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

function readSaved(): Theme | null {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'day' || saved === 'night' ? saved : null
  } catch {
    return null
  }
}
