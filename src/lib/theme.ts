export type Theme = 'day' | 'night'
const KEY = 'tb.theme'
const PAPER: Record<Theme, string> = { day: '#FBF3F0', night: '#171012' } // the browser's own bar takes the page colour

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'night' ? 'night' : 'day')

function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[theme])
}

export function initTheme() {
  setTheme(readSaved() ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day'))
}

/** Switches theme. The new theme spreads in a circle from the point that was tapped. */
export function toggleTheme(x: number, y: number): Theme {
  const next: Theme = currentTheme() === 'night' ? 'day' : 'night'
  const apply = () => {
    setTheme(next)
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
        { duration: 700, easing: 'cubic-bezier(.6,0,.3,1)', pseudoElement: '::view-transition-new(root)' },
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
