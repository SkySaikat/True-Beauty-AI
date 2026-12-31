import Lenis from 'lenis'

const query = (q: string) => matchMedia(q)
const WIDE = '(width >= 900px)' // two columns: the panel scrolls, not the page
let lenis: Lenis | null = null

/** Eased wheel scrolling for people with a mouse or trackpad. Touch and reduced motion keep the browser's own. */
export function smoothScroll(panel: HTMLElement) {
  const watched = [query('(hover: hover) and (pointer: fine)'), query(WIDE), query('(prefers-reduced-motion: reduce)')] as const
  const start = () => {
    lenis?.destroy()
    lenis = null
    const [fine, wide, still] = watched
    if (!fine.matches || still.matches) return
    // naiveDimensions: tabs change the height of what scrolls, so it is read when needed and never cached
    lenis = new Lenis({ autoRaf: true, naiveDimensions: true, ...(wide.matches && { wrapper: panel, content: panel, eventsTarget: panel.parentElement! }) })
  }
  start()
  for (const q of watched) q.addEventListener('change', start)
  return () => {
    for (const q of watched) q.removeEventListener('change', start)
    lenis?.destroy()
    lenis = null
  }
}

/** On a phone: how far the page scrolls before the photo has become the circle in the bar. Matches --travel in shell.css. */
export const travel = () => (document.querySelector<HTMLElement>('.stage')?.offsetHeight ?? 0) + 8
export const isWide = () => query(WIDE).matches

function jump(y: number, panel?: Element | null) {
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
  else if (isWide()) panel?.scrollTo(0, y)
  else scrollTo(0, y)
}

export function toTop() {
  if (lenis) lenis.scrollTo(0, { duration: 0.9 })
  else scrollTo({ top: 0, behavior: query('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

/** Called when the person picks another tab: bring the new tab's top into view.
    On a phone the photo keeps the size it has: a collapsed one stays in the bar, with the new content just under it. */
export function toTabTop(panel: Element | null | undefined) {
  if (isWide()) return jump(0, panel)
  const end = travel()
  if (scrollY > end) jump(end)
}

/** Changes the screen. The old text fades out over the new, and the photo glides from where it was to its new place. */
export function changeScreen(panel: HTMLElement | null, apply: () => void) {
  const top = () => jump(0, panel)
  if (!panel || query('(prefers-reduced-motion: reduce)').matches) {
    apply()
    return top()
  }
  const moving = [...document.querySelectorAll<HTMLElement>('.photo, .photo-clip')]
  // computed values, so a change in the middle of another one carries on from where the photo is
  const from = moving.map((el) => {
    const { transform, clipPath } = getComputedStyle(el)
    return { transform, clipPath }
  })
  const box = panel.getBoundingClientRect()
  const ghost = panel.cloneNode(true) as HTMLElement
  ghost.inert = true
  ghost.ariaHidden = 'true'
  ghost.classList.add('ghost')
  Object.assign(ghost.style, { top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px`, padding: getComputedStyle(panel).padding })
  const scrolled = panel.scrollTop
  document.querySelectorAll('.ghost').forEach((old) => old.remove())

  apply()
  top()

  panel.parentElement!.append(ghost)
  ghost.scrollTop = scrolled
  ghost.animate({ opacity: [1, 0] }, { duration: 160, easing: 'linear', fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove())
  panel.animate({ opacity: [0, 1] }, { duration: 260, easing: 'linear' })
  // only the start is given: the end is wherever the scroll-driven position is by then
  moving.forEach((el, i) => el.animate([{ offset: 0, ...from[i] }], { duration: 700, easing: 'cubic-bezier(.6, 0, .3, 1)' }))
}
