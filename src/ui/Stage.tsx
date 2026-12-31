import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createLiveTracker, findMesh, MESH_CONTOURS } from '../analysis'
import sampleAfter from '../assets/sample-after.jpg'
import sampleBefore from '../assets/sample-before.jpg'
import { BLUSH_POINTS, LIP_POINTS, paintMakeup } from '../lib/makeup'
import { coverMap, toCanvas } from '../lib/photo'
import { isWide, travel } from '../lib/scroll'
import type { Box, LiveHint, Makeup, Pt, Reading, Wearing, ZoneId } from '../types'
import { Compare } from './Compare'

/** The part of the photo that is left when it has shrunk into the bar: a square, in pixels of the full-size frame. */
type Square = { x: number; y: number; size: number }

function setCircle(el: HTMLElement, w: number, h: number, { x, y, size }: Square) {
  const k = 40 / size
  // a photo narrower than the screen stands in the middle: the corner is that much further away
  const peek = el.parentElement!
  const gap = Math.max(0, document.documentElement.clientWidth - 20 - peek.offsetLeft - peek.offsetWidth) // clientWidth: without the scrollbar
  peek.style.setProperty('--gap', `${gap}px`)
  const vars = {
    '--k': `${k}`, '--tx': `${w - 40 + gap - k * x}px`, '--ty': `${-48 - k * y}px`,
    '--ct': `${y}px`, '--cr': `${w - x - size}px`, '--cb': `${h - y - size}px`, '--cl': `${x}px`, '--cd': `${size / 2}px`,
  }
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, value)
}

/**
 * The person's photo, the one element that never leaves. On a phone it shrinks into the top bar as the page scrolls:
 * one CSS animation, played by the scroll position (see shell.css). `corner` holds it at the end of that journey.
 */
export function Stage({ live, corner, children }: { live: boolean; corner: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const photo = ref.current!.querySelector<HTMLElement>('.photo')!
    const watch = new ResizeObserver(() => {
      const { offsetWidth: w, offsetHeight: h } = photo
      const size = Math.min(w, h)
      // a photo that knows where its face is sets its own square
      if (size && !photo.dataset.aimed) setCircle(photo, w, h, { x: (w - size) / 2, y: (h - size) / 2, size })
    })
    watch.observe(photo)
    return () => watch.disconnect()
  }, [])

  // browsers without scroll-driven animations: the same animation, moved along by one variable
  useEffect(() => {
    if (CSS.supports('animation-timeline: scroll()')) return
    const shell = ref.current!.parentElement!
    let frame = 0
    const write = () => {
      frame = 0
      shell.style.setProperty('--p', String(Math.min(1, scrollY / travel())))
    }
    const onScroll = () => (frame ||= requestAnimationFrame(write))
    addEventListener('scroll', onScroll, { passive: true })
    write()
    return () => {
      removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
      shell.style.removeProperty('--p')
    }
  }, [corner])

  return (
    <section className="stage" ref={ref} data-live={live}>
      <div className="peek" inert={corner}>
        <div className="photo">
          <div className="photo-clip">{children}</div>
        </div>
      </div>
    </section>
  )
}

/** Shown before there is a photo: a sample person and one haircut drawn on them. Both pictures were made by the image model, so it is nobody's face. */
export function SamplePortrait() {
  return (
    <div className="sample">
      <Compare before={sampleBefore} after={sampleAfter} beforeLabel="Now" afterLabel="New cut" drift />
      <span className="sample-note">Sample person, made by AI</span>
    </div>
  )
}

function fit(canvas: HTMLCanvasElement, zoom = 1) {
  const ratio = (devicePixelRatio || 1) * zoom
  const { clientWidth: w, clientHeight: h } = canvas
  if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio)
  if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { ctx, w, h }
}

function drawContours(ctx: CanvasRenderingContext2D, mesh: Pt[], map: (p: Pt) => Pt, upTo = MESH_CONTOURS.length, zoom = 1) {
  ctx.lineWidth = 1.5 / zoom
  ctx.strokeStyle = 'rgb(255 255 255 / .9)'
  ctx.beginPath()
  for (const [a, b] of MESH_CONTOURS.slice(0, upTo)) {
    const p = mesh[a]
    const q = mesh[b]
    if (!p || !q) continue
    const from = map(p)
    const to = map(q)
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
  }
  ctx.stroke()
}

export type LiveState = LiveHint | 'ready' | 'no-face' | 'starting'
export type LiveHandle = { capture(): HTMLCanvasElement | null }

/** The camera, mirrored, with the face outline drawn on it as the model tracks it. */
export const LiveView = forwardRef<LiveHandle, { onState: (s: LiveState) => void; onError: (message: string) => void }>(
  function LiveView({ onState, onError }, ref) {
    const video = useRef<HTMLVideoElement>(null)
    const canvas = useRef<HTMLCanvasElement>(null)
    const report = useRef({ onState, onError })
    report.current = { onState, onError }

    useImperativeHandle(ref, () => ({
      capture: () => (video.current && video.current.videoWidth ? toCanvas(video.current, true) : null),
    }))

    useEffect(() => {
      let stream: MediaStream | null = null
      let stopTracking = () => {}
      let cancelled = false
      const el = video.current!

      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
        .then(async (s) => {
          if (cancelled) return s.getTracks().forEach((t) => t.stop())
          stream = s
          el.srcObject = s
          await el.play()
          stopTracking = createLiveTracker(el, (frame) => {
            const { ctx, w, h } = fit(canvas.current!)
            if (!frame) return report.current.onState('no-face')
            drawContours(ctx, frame.mesh, coverMap(el.videoWidth, el.videoHeight, w, h))
            report.current.onState(frame.hint ?? 'ready')
          })
        })
        .catch((error: unknown) => {
          const denied = error instanceof DOMException && error.name === 'NotAllowedError'
          report.current.onError(
            denied
              ? 'The camera is blocked for this site. Allow it in your browser, or use a photo instead.'
              : "I couldn't open a camera on this device. Use a photo instead.",
          )
        })

      return () => {
        cancelled = true
        stopTracking()
        stream?.getTracks().forEach((t) => t.stop())
      }
    }, [])

    return (
      <div className="live">
        <video ref={video} playsInline muted />
        <canvas ref={canvas} />
      </div>
    )
  },
)

export type Zones = Partial<Record<ZoneId, Box>>

const AREA: Record<ZoneId, string> = {
  forehead: 'Forehead', nose: 'Nose', chin: 'Chin', 'left-cheek': 'Cheek', 'right-cheek': 'Cheek', 'under-eyes': 'Under eyes', hair: 'Hair',
}
/** What the bar calls the areas of one finding. */
const nameAreas = (ids: ZoneId[]) => {
  const names = [...new Set(ids.map((id) => (id.endsWith('cheek') && ids.includes('left-cheek') && ids.includes('right-cheek') ? 'Cheeks' : AREA[id])))]
  return names.length > 2 ? 'Whole face' : names.join(' and ')
}

type View = { z: number; x: number; y: number }
type Map = (p: Pt) => Pt
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

const around = (boxes: Box[], map: Map) => {
  const lo = map({ x: Math.min(...boxes.map((b) => b.x)), y: Math.min(...boxes.map((b) => b.y)) })
  const hi = map({ x: Math.max(...boxes.map((b) => b.x + b.w)), y: Math.max(...boxes.map((b) => b.y + b.h)) })
  return { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, w: hi.x - lo.x, h: hi.y - lo.y }
}
/** Zooms so the area sits at `centre`, without ever showing past the edge of the picture. */
const viewOf = (area: { x: number; y: number }, z: number, w: number, h: number, centre: Pt): View => ({
  z, x: clamp(centre.x - z * area.x, w - z * w, 0), y: clamp(centre.y - z * area.y, h - z * h, 0),
})
const boxOf = (points: Pt[]): Box => {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const NONE: ZoneId[] = []
type PhotoProps = {
  photo: string
  mesh: Pt[] | null
  zones?: Zones
  marks?: ZoneId[] // the areas that carry a marker
  points?: Reading['samplePoints'] // while set, what was read is drawn: the outline first, then where colour was sampled
  busy?: boolean
  follow?: string // while set, the photo eases to the finding being read; a new value looks for the findings again
  makeup: Makeup
  onWear?: (state: Wearing) => void
  onArea: (name: string) => void
}

/** The person's photo. Everything that moves here is written straight to the elements, so scrolling never renders React. */
export function PhotoView({ photo, mesh, zones, marks = NONE, points, busy, follow, makeup, onWear, onArea }: PhotoProps) {
  const root = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const place = useRef<{ map: Map; rest: View; w: number; h: number; centre: Pt; zones: Zones } | null>(null)
  const shown = useRef<{ ids: ZoneId[]; box?: Box }>({ ids: [] })
  const found = useRef<{ photo: string; mesh: Pt[] | null } | null>(null) // landmarks: in memory only, never stored or sent
  const [loaded, setLoaded] = useState(false)
  const area = useRef(onArea)
  area.current = onArea

  /** Eases the photo to these areas, or back to the whole face, and lights their markers. */
  const show = (ids: ZoneId[], box?: Box) => {
    shown.current = { ids, box }
    area.current(nameAreas(ids))
    const p = place.current
    if (!p || !root.current) return // not measured yet, or leaving the screen
    const boxes = box ? [box] : ids.flatMap((id) => p.zones[id] ?? [])
    let view = p.rest
    if (boxes.length) {
      const a = around(boxes, p.map)
      view = viewOf(a, clamp(Math.min(p.w / (a.w * 2.4), p.h / (a.h * 2.4)), p.rest.z * 1.15, p.rest.z * 2.3), p.w, p.h, p.centre)
    }
    root.current.querySelector<HTMLElement>('.zoom')!.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`
    const small = !isWide() && scrollY > travel() * 0.6 // in the bar the area is named beside the circle, not inside it
    for (const el of root.current.querySelectorAll<HTMLElement>('.marker')) {
      const id = el.dataset.zone as ZoneId
      const b = p.zones[id]
      if (!b) continue
      // the middle of the area, except hair (all around the face: the crown) and both under-eyes (one of them, not the nose between)
      const spot = p.map({ x: b.x + b.w * (id === 'under-eyes' ? 0.16 : 0.5), y: b.y + b.h * (id === 'hair' ? 0.07 : 0.5) })
      const x = view.x + view.z * spot.x
      const y = view.y + view.z * spot.y
      el.style.transform = `translate(${x}px, ${y}px)`
      el.dataset.lit = String(ids.includes(id))
      el.dataset.named = String(ids.includes(id) && ids.length <= 3 && !small)
      // the label points away from the middle, unless the frame ends there
      el.dataset.flip = String(x < p.w / 2 ? x > 130 : x > p.w - 130)
    }
  }

  // where everything is, worked out once per size and per photo
  useLayoutEffect(() => {
    const el = root.current!
    const frame = el.closest<HTMLElement>('.photo')!
    const measure = () => {
      const { offsetWidth: w, offsetHeight: h } = el
      const pic = img.current!
      if (!w || !h || !pic.naturalWidth) return
      const map = coverMap(pic.naturalWidth, pic.naturalHeight, w, h)
      const all = zones ?? {}
      const boxes = Object.values(all)
      let rest: View = { z: 1, x: 0, y: 0 }
      let circle: Square = { size: Math.min(w, h), x: (w - Math.min(w, h)) / 2, y: (h - Math.min(w, h)) / 2 }
      if (boxes.length) {
        // the resting view is about the face, not the room behind it
        const head = around(boxes, map)
        rest = viewOf(head, clamp(Math.min(w / (head.w * 1.12), h / (head.h * 1.12)), 1, 4), w, h, { x: w / 2, y: h / 2 })
        const skin = Object.entries(all).filter(([id]) => id !== 'hair').map(([, box]) => box)
        const face = around(skin.length ? skin : boxes, map)
        const size = Math.min(w, h, Math.max(face.w, face.h) * rest.z * 1.5)
        circle = {
          size,
          x: clamp(rest.x + rest.z * face.x - size / 2, 0, w - size),
          y: clamp(rest.y + rest.z * face.y - size / 2, 0, h - size),
        }
      }
      frame.dataset.aimed = 'true'
      setCircle(frame, w, h, circle)
      const first = !place.current || place.current.w !== w || place.current.h !== h
      place.current = { map, rest, w, h, centre: { x: circle.x + circle.size / 2, y: circle.y + circle.size / 2 }, zones: all }
      if (first) el.dataset.still = 'true' // a new size is not a movement
      show(shown.current.ids, shown.current.box)
      if (first) {
        void el.offsetWidth
        delete el.dataset.still
      }
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => {
      watch.disconnect()
      delete frame.dataset.aimed
    }
  }, [loaded, zones, photo, marks.join()])

  // the finding that crosses the reading line, 40% down the window
  useEffect(() => {
    if (follow === undefined) return
    const reading = new Set<HTMLElement>()
    let timer = 0
    const watch = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) reading.add(target as HTMLElement)
          else reading.delete(target as HTMLElement)
        }
        const now = [...reading].at(-1)?.dataset.zones?.split(' ').filter(Boolean) ?? []
        const ids = now.flatMap((id) => (id === 'cheeks' ? ['left-cheek', 'right-cheek'] : id)) as ZoneId[]
        clearTimeout(timer)
        // a short wait before letting go, so moving on to the next finding goes straight there
        if (ids.length) show(ids)
        else timer = window.setTimeout(() => show([]), 180)
      },
      { rootMargin: '-40% 0px -59% 0px' },
    )
    for (const el of document.querySelectorAll('.finding[data-zones]')) watch.observe(el)
    return () => {
      watch.disconnect()
      clearTimeout(timer)
      show([])
    }
  }, [follow])

  // colour on the lips and cheeks
  const { lip, blush } = makeup
  const worn = useRef<Makeup>({})
  useEffect(() => {
    const changed = lip !== worn.current.lip ? LIP_POINTS : blush !== worn.current.blush ? BLUSH_POINTS : null
    worn.current = { lip, blush }
    if (!changed || !loaded) return
    const pic = img.current!
    const host = root.current!.querySelector('.makeup')!
    const peek = root.current!.closest<HTMLElement>('.peek')!
    let stale = false
    let timer = 0
    const close = () => {
      peek.dataset.open = 'false'
      removeEventListener('scroll', close)
    }
    const wear = async () => {
      if (lip || blush) onWear?.('busy')
      if (found.current?.photo !== photo) found.current = { photo, mesh: mesh ?? (lip || blush ? await findMesh(pic) : null) }
      const face = found.current.mesh
      if (stale) return
      onWear?.(face || !(lip || blush) ? 'done' : 'failed')
      const old = [...host.children].filter((el) => !(el as HTMLElement).dataset.leaving) as HTMLElement[]
      const fade = { duration: 300, easing: 'linear', fill: 'forwards' } as const
      if (face && (lip || blush)) {
        const layer = paintMakeup(pic, face, { lip, blush })
        host.append(layer)
        layer.animate({ opacity: [0, 1] }, fade)
      }
      for (const el of old) {
        el.dataset.leaving = 'true'
        el.animate({ opacity: [getComputedStyle(el).opacity, 0] }, fade).finished.then(() => el.remove(), () => el.remove())
      }
      if (!face) return
      // show the change where it happened; a photo that is only a circle in the bar grows for a moment
      show([], boxOf(changed.map((i) => face[i]!)))
      if (!isWide() && scrollY > travel() * 0.95) {
        peek.dataset.open = 'true'
        addEventListener('scroll', close, { passive: true }) // scrolling moves the photo itself, so the two never add up
      }
      timer = window.setTimeout(() => {
        show([])
        close()
      }, 2400)
    }
    // no network on the first try: the colour is simply not drawn, and the next tap tries again
    void wear().catch(() => {
      found.current = null
      if (!stale) onWear?.('failed')
    })
    return () => {
      stale = true
      clearTimeout(timer)
      close()
    }
  }, [lip, blush, loaded, photo])

  // the reading, drawn on the face
  useEffect(() => {
    const cv = canvas.current!
    if (!loaded || !points || !mesh) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dots = [...points.skin, ...points.eyes, ...points.hair]
    const start = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = still ? 10 : (now - start) / 1000
      const zoom = place.current?.rest.z ?? 1
      const { ctx, w, h } = fit(cv, zoom)
      const map = coverMap(img.current!.naturalWidth, img.current!.naturalHeight, w, h)
      drawContours(ctx, mesh, map, Math.ceil(MESH_CONTOURS.length * Math.min(1, t / 1.2)), zoom)
      const seen = Math.floor(Math.max(0, t - 1.2) / 0.12)
      ctx.fillStyle = '#fff'
      for (const p of dots.slice(0, seen)) {
        const { x, y } = map(p)
        ctx.beginPath()
        ctx.arc(x, y, 2.5 / zoom, 0, Math.PI * 2)
        ctx.fill()
      }
      if (t < 1.2 + dots.length * 0.12) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      fit(cv)
    }
  }, [points, loaded])

  return (
    <div className="look-at" ref={root} data-reading={!!points}>
      <div className="zoom">
        <img ref={img} src={photo} alt="Your photo" onLoad={() => setLoaded(true)} />
        <div className="makeup" />
        <canvas ref={canvas} />
      </div>
      {marks.map((id, i) => (
        <span className="marker" key={id} data-zone={id} aria-hidden="true" style={{ '--after': `${1200 + i * 350}ms` } as CSSProperties}>
          <i />
          <b className="glass-chip">{AREA[id]}</b>
        </span>
      ))}
      {busy && <div className="scanline" />}
    </div>
  )
}
