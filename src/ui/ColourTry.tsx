import { useEffect, useRef, useState } from 'react'
import { findParts } from '../analysis'
import { inkOn } from '../lib/colour'
import { toCanvas } from '../lib/photo'
import { canShow, readLayers, recolour, type Layer } from '../lib/recolour'
import type { Colour } from '../types'
import { Icon } from './bits'
import './colour-try.css'
import { Compare } from './Compare'

/** Hair and top colours shown on the person's own photo, worked out on the device: no picture is sent anywhere. */
export type ColourTryProps = { photo: string; hair: Colour[]; tops: Colour[] }

type Kind = 'hair' | 'clothes'
/** The photo and its masks, in memory only. The masks are biometric: never stored, logged or sent. */
type Ready = { canvas: HTMLCanvasElement; data: ImageData; layers: Record<Kind, Layer | null> }

async function read(photo: string): Promise<Ready> {
  const img = new Image()
  img.src = photo
  await img.decode()
  const canvas = toCanvas(img, false)
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  return { canvas, data, layers: readLayers(data.data, await findParts(canvas)) }
}

const withheld = (kind: Kind, colours: Colour[], { layers }: Ready) => {
  const layer = layers[kind]
  return colours.filter((c) => !layer || !canShow(kind, layer, c.hex))
}

/** Why some colours are not offered on this photo, in the person's words. */
function reasons(ready: Ready, hair: Colour[], tops: Colour[]): string[] {
  const noHair = withheld('hair', hair, ready), noTops = withheld('clothes', tops, ready)
  const one = (list: Colour[], many: string) => (list.length === 1 ? list[0]!.name : many)
  return [
    !ready.layers.hair ? 'I can’t see enough hair in this photo to colour it.'
      : noHair.length ? `${one(noHair, 'The lighter shades')} would need bleach first, so I can’t show it honestly here.` : '',
    !ready.layers.clothes ? 'I can’t see enough of your top in this photo to colour it.'
      : noTops.length ? `${one(noTops, 'Some tops')} can’t be shown over a dark top. Try a photo in a lighter one.` : '',
  ].filter(Boolean)
}

export function ColourTry({ photo, hair, tops }: ColourTryProps) {
  const section = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [ready, setReady] = useState<Ready | null>(null)
  const [failed, setFailed] = useState('')
  const [picked, setPicked] = useState<Partial<Record<Kind, string>>>({})
  const [result, setResult] = useState<{ url: string; swap: boolean } | null>(null)

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => entry!.isIntersecting && setSeen(true))
    watch.observe(section.current!)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!seen) return
    let gone = false
    setReady(null)
    setFailed('')
    // finding the hair holds the page for a moment, so the tab finishes fading in first
    const timer = setTimeout(() => {
      read(photo).then(
        (r) => gone || setReady(r),
        () => gone || setFailed('I couldn’t find your hair and top this time. Check your connection and try again.'),
      )
    }, 300)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [seen, photo, attempt])

  const shown = (kind: Kind) => {
    const hex = picked[kind], layer = ready?.layers[kind]
    return hex && layer && canShow(kind, layer, hex) ? hex : undefined
  }
  const hairHex = shown('hair'), topHex = shown('clothes')

  useEffect(() => {
    if (!ready || (!hairHex && !topHex)) return setResult(null)
    let gone = false, url = ''
    const { canvas, data, layers } = ready
    const px = new ImageData(new Uint8ClampedArray(data.data), data.width, data.height)
    if (topHex) recolour(px.data, 'clothes', layers.clothes!, topHex)
    if (hairHex) recolour(px.data, 'hair', layers.hair!, hairHex)
    canvas.getContext('2d')!.putImageData(px, 0, 0)
    // PNG, because JPEG would shift the skin by a shade
    canvas.toBlob((blob) => {
      if (gone || !blob) return
      url = URL.createObjectURL(blob)
      setResult((before) => ({ url, swap: !!before }))
    })
    return () => {
      gone = true
      URL.revokeObjectURL(url)
    }
  }, [ready, hairHex, topHex])

  const row = (kind: Kind, label: string, colours: Colour[]) => {
    const off = ready ? withheld(kind, colours, ready) : []
    return (
      <div className="try-row">
        <p className="label">{label}</p>
        <div className="try-paints" role="group" aria-label={label}>
          {colours.map((c) => {
            const on = picked[kind] === c.hex && !off.includes(c)
            return (
              <button type="button" className="paint" key={c.hex} aria-pressed={on} disabled={off.includes(c)} onClick={() => setPicked({ ...picked, [kind]: on ? undefined : c.hex })}>
                <i style={{ background: c.hex, color: inkOn(c.hex) }}>
                  <Icon name="check" />
                </i>
                {c.name}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <section className="section colour-try" ref={section}>
      <div className="group">
        <h2 className="display t-l">
          New colour, <em>right now.</em>
        </h2>
        <p className="small">Instant, and your photo never leaves your phone.</p>
      </div>
      <div className="card try-card" data-swap={result?.swap}>
        <Compare before={photo} after={result?.url} beforeLabel="Now" afterLabel="New colour" busy={ready || failed ? undefined : 'Finding your hair…'} aspect={1} />
        <div className="try-side">
          {row('hair', 'Hair', hair)}
          {row('clothes', 'Top', tops)}
          <div className="try-note small" role="status">
            {failed || (ready && (reasons(ready, hair, tops).join(' ') || 'Tap a colour to wear it. Tap it again to take it off.'))}
          </div>
          <div className="actions try-actions">
            {failed ? (
              <button type="button" className="btn btn-quiet btn-slim" onClick={() => setAttempt(attempt + 1)}>
                Try again
              </button>
            ) : (
              result && (
                <a className="link" href={result.url} download="my-new-colour.png">
                  Save picture
                </a>
              )
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
