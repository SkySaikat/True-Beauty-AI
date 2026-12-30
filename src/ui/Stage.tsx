import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createLiveTracker, MESH_CONTOURS } from '../analysis'
import { coverMap, toCanvas } from '../lib/photo'
import type { Box, LiveHint, Pt, Reading, ZoneId } from '../types'

/** The mirror: three nested fields of colour around whatever is being looked at. */
export type StageMode = 'nest' | 'live' | 'map'

export function Stage({ fields, mode, children }: { fields: [string, string, string]; mode: StageMode; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const vars = { '--field-1': fields[0], '--field-2': fields[1], '--field-3': fields[2] } as CSSProperties
  return (
    <section
      ref={ref}
      className="stage"
      data-mode={mode}
      style={vars}
      // the night spotlight follows the pointer; set straight on the element so nothing re-renders
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--mx', `${e.clientX - box.left}px`)
        e.currentTarget.style.setProperty('--my', `${e.clientY - box.top}px`)
      }}
    >
      <div className="nest">
        <i />
        <i />
        <div className="portrait">{children}</div>
      </div>
    </section>
  )
}

/** The drawn sample person shown before there is a photo. */
export function SamplePortrait({ drape }: { drape: string }) {
  const vars = { '--skin': '#B9805A', '--hair': '#2B1B14', '--drape': drape } as CSSProperties
  return (
    <svg viewBox="0 0 300 380" preserveAspectRatio="xMidYMid slice" style={vars} aria-hidden="true">
      <path className="hr" d="M78 150C70 56 230 56 222 150c10 80 18 140 28 190H50c10-50 18-110 28-190Z" />
      <path className="sk" d="M30 380c6-80 70-110 120-110s114 30 120 110Z" />
      <rect className="sk2" x="127" y="200" width="46" height="78" rx="18" />
      <ellipse className="sk" cx="150" cy="150" rx="58" ry="74" />
      <path className="hr" d="M152 74c-34 4-60 34-62 92-8-46 6-90 62-98Z" />
      <path className="hr" d="M148 74c34 4 60 34 62 92 8-46-6-90-62-98Z" />
      <path className="drape" d="M22 380c8-62 62-94 96-100 14 20 50 20 64 0 34 6 88 38 96 100Z" />
    </svg>
  )
}

function fit(canvas: HTMLCanvasElement) {
  const ratio = devicePixelRatio || 1
  const { clientWidth: w, clientHeight: h } = canvas
  if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio)
  if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { ctx, w, h }
}

function drawContours(ctx: CanvasRenderingContext2D, mesh: Pt[], map: (p: Pt) => Pt, upTo = MESH_CONTOURS.length) {
  ctx.lineWidth = 1.5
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

/** The photo. While `scan` is set it draws what was read: the outline first, then where colour was sampled.
    With `zones` it is a face map: every area that was checked is marked, and the `active` ones are lit. */
export function PhotoView({ photo, scan, busy, zones, active = [] }: { photo: string; scan?: { mesh: Pt[]; points: Reading['samplePoints'] }; busy?: boolean; zones?: Zones; active?: ZoneId[] }) {
  const img = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [loaded, setLoaded] = useState(false)
  // the frame grows when the plan opens; the map must be redrawn at its final size
  const [size, setSize] = useState('')
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => entry && setSize(`${entry.contentRect.width}x${entry.contentRect.height}`))
    watch.observe(canvas.current!)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const el = img.current
    const cv = canvas.current
    if (!el || !cv || !loaded) return
    const frameEl = cv.parentElement!
    if (!scan) {
      const { ctx, w, h } = fit(cv)
      const boxes = Object.values(zones ?? {})
      if (!zones || !boxes.length) return void (frameEl.style.transform = '')
      const map = coverMap(el.naturalWidth, el.naturalHeight, w, h)
      // zoom the whole picture onto the head, so the map is about the face and not the room behind it
      const lo = map({ x: Math.min(...boxes.map((b) => b.x)), y: Math.min(...boxes.map((b) => b.y)) })
      const hi = map({ x: Math.max(...boxes.map((b) => b.x + b.w)), y: Math.max(...boxes.map((b) => b.y + b.h)) })
      const zoom = Math.max(1, Math.min(w / ((hi.x - lo.x) * 1.25), h / ((hi.y - lo.y) * 1.25), 4))
      const shift = (centre: number, size: number) => Math.min(0, Math.max(size - zoom * size, size / 2 - zoom * centre))
      frameEl.style.transform = `translate(${shift((lo.x + hi.x) / 2, w)}px, ${shift((lo.y + hi.y) / 2, h)}px) scale(${zoom})`
      for (const [id, box] of Object.entries(zones) as [ZoneId, Box][]) {
        const a = map({ x: box.x, y: box.y })
        const b = map({ x: box.x + box.w, y: box.y + box.h })
        const lit = active.includes(id)
        const tick = Math.min(14 / zoom, (b.x - a.x) / 3, (b.y - a.y) / 3)
        ctx.lineWidth = (lit ? 3 : 2) / zoom
        ctx.strokeStyle = lit ? '#fff' : 'rgb(255 255 255 / .7)'
        if (lit) {
          ctx.fillStyle = 'rgb(255 255 255 / .22)'
          ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y)
          ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)
          continue
        }
        // corner ticks only: the area is marked without boxing in the face
        ctx.beginPath()
        for (const [x, y, dx, dy] of [[a.x, a.y, 1, 1], [b.x, a.y, -1, 1], [a.x, b.y, 1, -1], [b.x, b.y, -1, -1]] as const) {
          ctx.moveTo(x + dx * tick, y)
          ctx.lineTo(x, y)
          ctx.lineTo(x, y + dy * tick)
        }
        ctx.stroke()
      }
      return
    }

    frameEl.style.transform = ''
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const dots = [...scan.points.skin, ...scan.points.eyes, ...scan.points.hair]
    const start = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = still ? 10 : (now - start) / 1000
      const { ctx, w, h } = fit(cv)
      const map = coverMap(el.naturalWidth, el.naturalHeight, w, h)
      drawContours(ctx, scan.mesh, map, Math.ceil(MESH_CONTOURS.length * Math.min(1, t / 1.2)))
      const shown = Math.floor(Math.max(0, t - 1.2) / 0.12)
      dots.slice(0, shown).forEach((p, i) => {
        const { x, y } = map(p)
        const age = Math.min(1, (t - 1.2 - i * 0.12) / 0.5)
        ctx.strokeStyle = `rgb(255 255 255 / ${1 - age})`
        ctx.beginPath()
        ctx.arc(x, y, 4 + age * 14, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(x, y, 3.5, 0, Math.PI * 2)
        ctx.fill()
      })
      if (t < 1.2 + dots.length * 0.12 + 0.6) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [scan, loaded, zones, active.join(), size])

  return (
    <div className="zoomable">
      <img ref={img} src={photo} alt="Your photo" onLoad={() => setLoaded(true)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      {busy && <div className="scanline" style={{ position: 'absolute' }} />}
    </div>
  )
}
