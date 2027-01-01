import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Box } from '../types'

/**
 * One picture box that shows a before and an after of the same person.
 * While `after` is missing it shows `before` with the `busy` caption (a picture is being drawn).
 * When `after` arrives it is revealed by a sweep from the original, and the divider can then be dragged.
 * `crop` zooms both pictures to the same part of the photo (0..1 coordinates). `drift` moves the divider by itself until the person drags it.
 */
export type CompareProps = {
  before: string
  after?: string
  beforeLabel: string
  afterLabel: string
  busy?: string
  aspect?: number
  crop?: Box
  drift?: boolean
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const DRIFT = [0.32, 0.7] as const

export function Compare({ before, after, beforeLabel, afterLabel, busy, aspect = 3 / 4, crop, drift }: CompareProps) {
  const box = useRef<HTMLElement>(null)
  const over = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const at = useRef(1) // where the divider is, 0..1 from the left; the after picture shows to its right
  const drag = useRef<{ x: number; grip: number; moved: boolean } | null>(null)
  const drifting = useRef<Animation[]>([])
  const [shown, setShown] = useState('') // the after picture that has loaded, so the sweep never uncovers an empty box

  // straight to the elements: a drag never renders
  const put = (x: number, how: 'follow' | 'ease' | 'sweep') => {
    if (!over.current) return // the after picture was taken away while a move was waiting
    at.current = Math.min(1, Math.max(0, x))
    box.current!.dataset.move = how
    over.current!.style.clipPath = `inset(0 0 0 ${at.current * 100}%)`
    bar.current!.style.transform = `translateX(${at.current * 100}%)`
    handle.current!.setAttribute('aria-valuenow', String(Math.round(at.current * 100)))
    box.current!.dataset.side = at.current < 0.24 ? 'after' : at.current > 0.76 ? 'before' : ''
  }

  const stopDrift = () => {
    if (!drifting.current.length) return
    const frame = box.current!.getBoundingClientRect()
    const x = (bar.current!.getBoundingClientRect().left - frame.left) / frame.width
    for (const a of drifting.current) a.cancel()
    drifting.current = []
    put(x, 'follow')
  }

  // A picture drawn again starts covered, like the first. One picture that replaces another (a new colour) keeps the divider where it is.
  const open = useRef(false) // the after picture has been uncovered
  useLayoutEffect(() => {
    if (!after) open.current = false
    else if (!open.current) put(1, 'follow')
  }, [after])

  useEffect(() => {
    if (!after || shown !== after || open.current) return
    if (!drift || still()) {
      // the new picture fills the box, with a sliver of the old one left to pull back
      const frame = requestAnimationFrame(() => {
        open.current = true
        put(drift ? 0.5 : 0.1, drift ? 'follow' : 'sweep')
      })
      return () => cancelAnimationFrame(frame)
    }
    open.current = true
    put(DRIFT[0], 'follow')
    const timing: KeyframeAnimationOptions = { duration: 5200, direction: 'alternate', iterations: Infinity, easing: 'cubic-bezier(.45, 0, .55, 1)' }
    drifting.current = [
      over.current!.animate({ clipPath: DRIFT.map((x) => `inset(0 0 0 ${x * 100}%)`) }, timing),
      bar.current!.animate({ transform: DRIFT.map((x) => `translateX(${x * 100}%)`) }, timing),
    ]
    return () => {
      for (const a of drifting.current) a.cancel()
      drifting.current = []
      open.current = false
    }
  }, [after, shown, drift])

  const place = (clientX: number) => {
    const frame = box.current!.getBoundingClientRect()
    return (clientX - frame.left) / frame.width
  }
  const onPointerDown = (e: PointerEvent) => {
    if (!after || !e.isPrimary || e.button !== 0) return
    stopDrift()
    const onHandle = handle.current!.contains(e.target as Node)
    // mid-sweep the drawn position is ahead of the target, so the grip is measured from the screen
    const drawn = place(bar.current!.getBoundingClientRect().left)
    drag.current = { x: e.clientX, grip: onHandle ? place(e.clientX) - drawn : 0, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    // a few pixels of slack, so a finger that is scrolling the page does not move the divider
    if (!d.moved && Math.abs(e.clientX - d.x) < 4) return
    d.moved = true
    put(place(e.clientX) - d.grip, 'follow')
  }
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d && !d.moved && !d.grip) put(place(e.clientX), 'ease')
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at.current - 0.05, ArrowDown: at.current - 0.05, ArrowRight: at.current + 0.05, ArrowUp: at.current + 0.05, Home: 0, End: 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const drifted = drifting.current.length > 0
    stopDrift()
    put(drifted ? at.current + (to < at.current ? -0.05 : 0.05) : to, 'ease')
  }

  const ready = !!after && shown === after
  return (
    <figure
      className="compare"
      ref={box}
      style={{ aspectRatio: aspect }}
      data-ready={ready}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
    >
      <Picture src={before} alt={beforeLabel} crop={crop} aspect={aspect} />
      {after && (
        <>
          <div className="compare-after" ref={over} style={{ clipPath: 'inset(0 0 0 100%)' }}>
            <Picture src={after} alt={afterLabel} crop={crop} aspect={aspect} onReady={() => setShown(after)} />
          </div>
          <div className="compare-bar" ref={bar} style={{ transform: 'translateX(100%)' }}>
            <div
              className="compare-handle"
              ref={handle}
              role="slider"
              tabIndex={0}
              aria-label={`Compare ${beforeLabel} and ${afterLabel}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={100}
              onKeyDown={onKeyDown}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M7.5 5.5 3 10l4.5 4.5M12.5 5.5 17 10l-4.5 4.5" />
              </svg>
            </div>
          </div>
        </>
      )}
      {!ready && busy !== undefined && <i className="compare-shimmer" />}
      <figcaption>
        {(ready || busy === undefined) && <span className="glass-chip" data-of="before">{beforeLabel}</span>}
        {ready && <span className="glass-chip" data-of="after">{afterLabel}</span>}
        {!ready && busy !== undefined && <span className="glass-chip" data-of="busy" role="status">{busy}</span>}
      </figcaption>
    </figure>
  )
}

/** Fills its box, or with `crop` shows that part of the picture as large as the box allows. */
function Picture({ src, alt, crop, aspect, onReady }: { src: string; alt: string; crop?: Box; aspect: number; onReady?: () => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  let style = {}
  if (crop && size) {
    // in units of the picture: the smallest window of the box's shape that holds the crop, kept inside the picture
    const shape = (aspect * size.h) / size.w
    const w = Math.min(1, shape, Math.max(crop.w, crop.h * shape))
    const h = w / shape
    const x = Math.min(Math.max(crop.x + crop.w / 2 - w / 2, 0), 1 - w)
    const y = Math.min(Math.max(crop.y + crop.h / 2 - h / 2, 0), 1 - h)
    style = { width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }
  }
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      style={{ ...style, opacity: size ? 1 : 0 }}
      onLoad={(e) => {
        const img = e.currentTarget
        setSize({ w: img.naturalWidth, h: img.naturalHeight })
        // decoded first, so the sweep does not start on a frame spent decoding
        void img.decode().then(onReady, onReady)
      }}
    />
  )
}
