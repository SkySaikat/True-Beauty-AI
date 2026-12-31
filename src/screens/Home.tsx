import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ask, describe, OCCASIONS, planOccasion, SUGGESTED, UNKNOWN } from '../advice'
import { askModel, renderLook } from '../lib/ai'
import { shareCard } from '../lib/share'
import type { BasedOn, BestieContext, Box, Colour, Finding, Look, OccasionId, ShelfItem, Step, ZoneId } from '../types'
import { cap, Say, Sq, Timer } from '../ui/bits'

export const TABS = [
  ['skin', 'Skin'],
  ['hair', 'Hair'],
  ['try', 'Try on'],
  ['style', 'Style'],
  ['shop', 'Shop'],
  ['bestie', 'Bestie'],
] as const
export type Tab = (typeof TABS)[number][0]

type Props = {
  ctx: BestieContext
  photo: string
  tab: Tab
  onTab: (tab: Tab) => void
  onZones: (zones: ZoneId[]) => void
  focus: Colour
  onFocus: (c: Colour) => void
  onReset: () => void
  onRetake: () => void
}

export function Home(props: Props) {
  const { tab, onTab, onZones } = props
  const top = useRef<HTMLDivElement>(null)
  const opened = useRef(tab)
  const index = TABS.findIndex(([id]) => id === tab)
  // which way the last tab change went, so the new panel comes in from that side
  const [moved, setMoved] = useState({ index, dir: 0 })
  if (moved.index !== index) setMoved({ index, dir: Math.sign(index - moved.index) })
  useLayoutEffect(() => {
    onZones([])
    // a new tab starts at its top: the page on a phone, the panel's own scroll on a wide screen
    if (opened.current !== tab) {
      scrollTo(0, 0)
      top.current?.closest('.panel')?.scrollTo(0, 0)
    }
    opened.current = tab
  }, [tab, onZones])

  return (
    <div className="col" ref={top}>
      <div className="tabs" role="tablist" aria-label="Your plan" style={{ '--tab': index, '--tabs': TABS.length } as CSSProperties}>
        <span className="tab-pill" aria-hidden="true" />
        {TABS.map(([id, label]) => (
          <button type="button" role="tab" key={id} aria-selected={tab === id} onClick={() => onTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="slide" data-dir={moved.dir} key={tab}>
        {tab === 'skin' && <Skin {...props} />}
        {tab === 'hair' && <Hair {...props} />}
        {tab === 'style' && <Style {...props} />}
        {tab === 'shop' && <Shop {...props} />}
        {tab === 'bestie' && <Bestie {...props} />}
      </div>
      {/* stays mounted, so pictures already drawn survive a change of tab */}
      <div role="tabpanel" className="slide" data-dir={moved.dir} hidden={tab !== 'try'}>
        <TryOn looks={props.ctx.guide.looks} photo={props.photo} zones={props.ctx.reading.zones} />
      </div>
      <section className="section chips" style={{ gap: 24 }}>
        <button type="button" className="link" onClick={props.onRetake}>
          Retake my photo
        </button>
        <button type="button" className="link" onClick={props.onReset}>
          Delete everything and start over
        </button>
      </section>
    </div>
  )
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
const count = (n: number, thing: string) => `${COUNT[n] ?? n} thing${n === 1 ? '' : 's'} your ${thing} needs.`
const sentence = (titles: string[]) => cap(titles.map((t) => t.replace(/^./, (c) => c.toLowerCase())).join(', ')) + '.'

/** The part of the person's own photo a finding is about, zoomed in. */
function Crop({ photo, box, aspect }: { photo: string; box: Box; aspect: number }) {
  // a square in pixels, a little wider than the area, centred on it
  const w = Math.min(1, Math.max(box.w, box.h / aspect) * 1.2)
  const h = w * aspect
  const x = Math.min(Math.max(box.x + box.w / 2 - w / 2, 0), 1 - w)
  const y = Math.min(Math.max(box.y + box.h / 2 - h / 2, 0), Math.max(0, 1 - h))
  return (
    <div className="crop">
      <img
        src={photo}
        alt=""
        style={{
          width: `${100 / w}%`,
          left: `${(-x / w) * 100}%`,
          top: `${(-y / h) * 100}%`,
        }}
      />
    </div>
  )
}

/** The person's face cropped from a photo, or with `hair` the whole head. */
export function FaceCrop({ photo, zones, hair }: { photo: string; zones: BestieContext['reading']['zones']; hair?: boolean }) {
  const aspect = useAspect(photo)
  const boxes = Object.entries(zones).flatMap(([id, box]) => (id === 'hair' && !hair ? [] : box))
  if (!aspect || !boxes.length) return <img src={photo} alt="" />
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const box = {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  }
  return <Crop photo={photo} box={box} aspect={aspect} />
}

function useAspect(photo: string) {
  const [aspect, setAspect] = useState(0)
  useEffect(() => {
    const img = new Image()
    img.onload = () => setAspect(img.naturalWidth / img.naturalHeight)
    img.src = photo
  }, [photo])
  return aspect
}

function Product({ item }: { item: ShelfItem }) {
  return (
    <li>
      <b>{cap(item.title)}</b>
      <span>
        {item.how ?? item.why} <span className="small">Look for: {item.lookFor.join(', ')}.</span>
      </span>
    </li>
  )
}

function FindingCard({
  f,
  photo,
  aspect,
  zones,
  onZones,
}: {
  f: Finding
  photo: string
  aspect: number
  zones: BestieContext['reading']['zones']
  onZones: Props['onZones']
}) {
  const box = f.zones.map((z) => zones[z]).find(Boolean)
  return (
    <article className={box && aspect ? 'finding' : 'finding plain'} onPointerEnter={() => onZones(f.zones)} onPointerLeave={() => onZones([])}>
      {box && aspect > 0 && <Crop photo={photo} box={box} aspect={aspect} />}
      <div className="stack" style={{ gap: 6 }}>
        <h2 className="display t-m">{f.title}</h2>
        <p className="small">{f.saw}</p>
        <p>{f.because}</p>
      </div>
      <div className="wide stack">
        <p className="label">Do this</p>
        <ol className="todo">
          {f.todo.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        {f.products.length > 0 && (
          <>
            <p className="label">Use</p>
            <ul className="steps">
              {f.products.map((item) => (
                <Product key={item.id} item={item} />
              ))}
            </ul>
          </>
        )}
        <p>
          <b>What to expect.</b> {f.expect}
        </p>
      </div>
      <details>
        <summary className="link">Ingredients, what to skip, and when to see a pro</summary>
        <div className="stack" style={{ marginBlock: 12 }}>
          <ul className="steps">
            {f.actives.map((a) => (
              <li key={a.name}>
                <b>{a.name}</b>
                <span>
                  {a.does} <span className="small">{a.how}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="label">Skip</p>
          <ul className="dots">
            {f.avoid.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          {f.seeAPro && (
            <p>
              <b>See a dermatologist.</b> {f.seeAPro}
            </p>
          )}
        </div>
      </details>
    </article>
  )
}

function Findings({ area, ctx, photo, onZones }: Props & { area: Finding['area'] }) {
  const aspect = useAspect(photo)
  const mine = ctx.guide.findings.filter((f) => f.area === area)
  return (
    <section className="section">
      {mine.map((f) => (
        <FindingCard key={f.id} f={f} photo={photo} aspect={aspect} zones={ctx.reading.zones} onZones={onZones} />
      ))}
    </section>
  )
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps">
      {steps.map((step) => (
        <li key={step.id}>
          <b>{step.title}</b>
          <span>
            <b>{cap(step.product)}.</b> {step.why}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** The way into the pictures, placed where it cannot be missed. */
function SeeItOnMe({ ctx, onTab }: Props) {
  return (
    <section className="section">
      <div className="note stack" style={{ gap: 12 }}>
        <h2 className="display t-m">See a new haircut on your own face.</h2>
        <p>
          I picked {ctx.guide.looks.length} looks for your {ctx.reading.faceShape.shape} face. I’ll draw each one on your photo.
        </p>
        <div>
          <button type="button" className="btn" onClick={() => onTab('try')}>
            See it on me
          </button>
        </div>
      </div>
    </section>
  )
}

function Skin(props: Props) {
  const { guide } = props.ctx
  const { routine } = guide
  const mine = guide.findings.filter((f) => f.area === 'skin')
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">{mine.length ? count(mine.length, 'skin') : 'Your skin is in a good place.'}</h1>
        <p className="lede">
          {mine.length ? `${sentence(mine.map((f) => f.title))} Most important first.` : 'Nothing to fix. The routine below keeps it that way.'}
        </p>
      </section>
      <SeeItOnMe {...props} />
      {mine.length > 0 && <Findings {...props} area="skin" />}
      <section className="section">
        <h2 className="display t-l">Your routine.</h2>
        <p className="note">
          <b>One new product at a time.</b> {guide.oneAtATime}
        </p>
        <h3 className="display t-m">Morning</h3>
        <Steps steps={routine.am} />
        <h3 className="display t-m">Night</h3>
        <Steps steps={routine.pm} />
        <h3 className="display t-m">Each week</h3>
        <Steps steps={routine.weekly} />
      </section>
      <section className="section">
        <h2 className="display t-m">Ice</h2>
        <p>{routine.ice.how}</p>
        {routine.ice.seconds > 0 && <Timer seconds={routine.ice.seconds} title="Ice your face" />}
        <p className="small">{routine.ice.skipIf}</p>
      </section>
      <section className="section">
        <h2 className="display t-m">Brush</h2>
        <p>{routine.brush.how}</p>
        <Timer seconds={routine.brush.seconds} title="Brush your teeth" />
        <p className="small">This is everyday care, not medical advice. For anything that won’t settle, see a dermatologist.</p>
      </section>
    </>
  )
}

type Drawn = { kind: 'drawing' } | { kind: 'done'; image: string } | { kind: 'off' } | { kind: 'error'; message: string }

const DRAWING = ['Sending your photo', 'Drawing the new look', 'Checking it still looks like you']

function DrawingCaption() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, DRAWING.length - 1)), 4000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span role="status">
      <span className="swap" key={step}>
        {DRAWING[step]}
      </span>
    </span>
  )
}

/** The original with a shimmer while drawing; the new picture then wipes in over it, once. */
function NewLook({ original, drawn }: { original: ReactNode; drawn?: ReactNode }) {
  const [revealed, setRevealed] = useState(false)
  return (
    <div className={!drawn ? 'frame shimmer' : revealed ? 'frame' : 'frame wipe'} onAnimationEnd={(e) => e.animationName === 'wipe' && setRevealed(true)}>
      {original}
      {drawn}
    </div>
  )
}

/** Looks drawn on the person's own photo by the image model. The photo leaves the device only after they agree. */
function TryOn({ looks, photo, zones }: { looks: Look[]; photo: string; zones: BestieContext['reading']['zones'] }) {
  const [agreed, setAgreed] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const [drawn, setDrawn] = useState<Record<string, Drawn>>({})
  const set = (id: string, state: Drawn) => setDrawn((d) => ({ ...d, [id]: state }))

  const draw = async (look: Look) => {
    // nothing is sent without the tick: a tap without it leads back to the box
    if (!agreed) {
      box.current?.scrollIntoView({ block: 'center' })
      return box.current?.focus({ preventScroll: true })
    }
    set(look.id, { kind: 'drawing' })
    const result = await renderLook(photo, look.prompt)
    set(
      look.id,
      result.kind === 'ok'
        ? { kind: 'done', image: result.value }
        : result.kind === 'not-connected'
          ? { kind: 'off' }
          : { kind: 'error', message: result.message },
    )
  }

  return (
    <section className="section">
      <h1 className="display t-xl">See it on you.</h1>
      <p className="lede">
        I picked these for your face shape, your hair and your colours. Choose one and I’ll draw it on your own photo. It takes about 15 seconds. Your face and
        skin stay exactly as they are.
      </p>
      <label className="check">
        <input ref={box} type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        Send my photo to Google’s Gemini to draw these looks. Nothing else leaves this device.
      </label>
      {!agreed && <p className="small">Tick the box first. Then choose a look.</p>}
      {(['hair', 'outfit'] as const).map((kind) => (
        <div className="stack" key={kind}>
          <h2 className="display t-l">{kind === 'hair' ? 'Haircuts and colour' : 'Outfits in your colours'}</h2>
          {looks
            .filter((look) => look.kind === kind)
            .map((look) => {
              const state = drawn[look.id]
              return (
                <article className="look" key={look.id}>
                  <h3 className="display t-m">{look.name}</h3>
                  <p>{look.why}</p>
                  {(state?.kind === 'drawing' || state?.kind === 'done') && (
                    <>
                      <div className="pair">
                        <figure>
                          {kind === 'hair' ? <FaceCrop photo={photo} zones={zones} hair /> : <img src={photo} alt="" />}
                          <figcaption>You now</figcaption>
                        </figure>
                        <figure>
                          {/* a haircut keeps the framing, so the same crop shows the same head; an outfit needs the whole picture */}
                          <NewLook
                            key={state.kind}
                            original={kind === 'hair' ? <FaceCrop photo={photo} zones={zones} hair /> : <img src={photo} alt="" />}
                            drawn={state.kind === 'done' && (kind === 'hair' ? <FaceCrop photo={state.image} zones={zones} hair /> : <img src={state.image} alt={look.name} />)}
                          />
                          <figcaption>{state.kind === 'done' ? look.name : <DrawingCaption />}</figcaption>
                        </figure>
                      </div>
                      {state.kind === 'done' && (
                        <>
                          <p className="small">
                            {kind === 'hair'
                              ? 'Drawn by AI. A real cut will sit a little differently, so show this to your stylist as a guide.'
                              : 'Drawn by AI. Real fabric falls a little differently, so use this to judge the colour and the shape.'}
                          </p>
                          <a className="link" href={state.image} download={`${look.id}.jpg`}>
                            Save the full picture
                          </a>
                        </>
                      )}
                    </>
                  )}
                  {state?.kind === 'off' && (
                    <p className="note">
                      <b>The picture maker isn’t switched on yet.</b> Nothing was sent. Try again later.
                    </p>
                  )}
                  {state?.kind === 'error' && <p role="alert">{state.message}</p>}
                  <div>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      disabled={state?.kind === 'drawing'}
                      onClick={() => draw(look)}
                    >
                      {state?.kind === 'drawing' ? 'Drawing you…' : state?.kind === 'done' ? 'Draw it again' : state ? 'Try again' : 'Show me'}
                    </button>
                  </div>
                </article>
              )
            })}
        </div>
      ))}
    </section>
  )
}

function Hair(props: Props) {
  const { guide, answers, reading } = props.ctx
  const { hair } = guide
  const mine = guide.findings.filter((f) => f.area === 'hair')
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">{mine.length ? count(mine.length, 'hair') : 'Your hair is in a good place.'}</h1>
        <p className="lede">
          {mine.length ? `${sentence(mine.map((f) => f.title))} ` : ''}Your hair is {answers.hairTexture}, {answers.hairLength} and{' '}
          {answers.hairVolume === 'medium' ? 'medium in volume' : answers.hairVolume}.
        </p>
      </section>
      {mine.length > 0 && <Findings {...props} area="hair" />}
      <section className="section">
        <h2 className="display t-l">Everyday care for {answers.hairTexture} hair.</h2>
        <ul className="steps">
          <li>
            <b>Wash</b>
            <span>{hair.care.washEvery}</span>
          </li>
          <li>
            <b>Detangle</b>
            <span>{hair.care.detangle}</span>
          </li>
          <li>
            <b>Dry</b>
            <span>{hair.care.dry}</span>
          </li>
        </ul>
        <p className="label">Use</p>
        <ul className="dots">
          {hair.care.use.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
        <p className="label">Skip</p>
        <ul className="dots">
          {hair.care.avoid.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
        <p>{hair.tip}</p>
      </section>
      <section className="section">
        <h2 className="display t-l">Cuts for your {reading.faceShape.shape} face.</h2>
        <ul className="steps">
          {hair.cuts.map((cut) => (
            <li key={cut.name}>
              <b>{cut.name}</b>
              <span>{cut.why}</span>
            </li>
          ))}
          <li>
            <b>Skip</b>
            <span>{hair.skip}</span>
          </li>
        </ul>
        <p className="label">Colour ideas</p>
        <div className="row" style={{ gap: 12, maxWidth: 420 }}>
          {hair.colours.map((c) => (
            <div className="tile" key={c.hex}>
              <Sq colour={c} />
              <span>
                <b>{c.name}.</b> {cap(c.wear)}
              </span>
            </div>
          ))}
        </div>
      </section>
      <SeeItOnMe {...props} />
    </>
  )
}

const TOPIC: Record<BasedOn['topic'], string> = {
  haircut: 'Hair',
  neckline: 'Collars and necklines',
  glasses: 'Glasses',
  makeup: 'Makeup',
  'facial-hair': 'Beard and moustache',
  jewellery: 'Jewellery',
  colour: 'Colour',
  brows: 'Brows',
}

function Tiles({ colours, focus, onFocus }: { colours: Colour[]; focus: Colour; onFocus: (c: Colour) => void }) {
  return (
    <div className="row">
      {colours.map((c) => (
        <Sq key={c.hex + c.name} colour={c} picked={focus.hex === c.hex} onPick={onFocus} />
      ))}
    </div>
  )
}

function Style({ ctx, focus, onFocus }: Props) {
  const { guide, reading } = ctx
  const { palette } = guide
  const [shared, setShared] = useState('')
  // the last tile stretches so the grid never ends on a gap
  const gap = (4 - ((palette.best.length + 3) % 4)) % 4

  return (
    <>
      <section className="section">
        <h1 className="display t-xl">What suits you, and why.</h1>
        <p className="lede">
          Your face is {reading.faceShape.shape} and your colouring is {guide.seasonName}. {guide.tagline}
        </p>
      </section>
      <section className="section">
        <h2 className="display t-l">Wear these.</h2>
        <div className="mosaic">
          {palette.best.map((c, i) => (
            <Sq
              key={c.hex}
              colour={c}
              picked={focus.hex === c.hex}
              onPick={onFocus}
              style={i === palette.best.length - 1 && gap ? { gridColumn: `span ${gap + 1}`, aspectRatio: 'auto' } : undefined}
            />
          ))}
        </div>
        <p aria-live="polite">
          <b>{focus.name}.</b> {cap(focus.wear)}
        </p>
        <p className="label">Your neutrals</p>
        <Tiles colours={palette.neutrals} focus={focus} onFocus={onFocus} />
        <p className="label">Your accents</p>
        <Tiles colours={palette.accents} focus={focus} onFocus={onFocus} />
        <p className="label">Lips and blush</p>
        <Tiles colours={[...palette.lips, palette.blush]} focus={focus} onFocus={onFocus} />
        <p className="label">Skip these near your face</p>
        <div className="row" style={{ maxWidth: 300 }}>
          {palette.avoid.map((c) => (
            <Sq key={c.hex} colour={c} skip />
          ))}
        </div>
        <div className="chips" style={{ alignItems: 'center', gap: 16 }}>
          <button
            type="button"
            className="btn"
            onClick={() => shareCard(guide).then(setShared, () => setShared('I couldn’t make the picture on this device.'))}
          >
            Share my colours
          </button>
          <span className="small" role="status">
            {shared}
          </span>
        </div>
      </section>
      <section className="section">
        {guide.basedOn.map((b) => (
          <div className="because" key={b.because + b.topic}>
            <p className="label">{TOPIC[b.topic]}</p>
            <p className="say">{b.because}.</p>
            <p>{b.advice}</p>
          </div>
        ))}
      </section>
    </>
  )
}

const SHELVES: [string, ShelfItem['kind'][]][] = [
  ['Start with these three', ['cleanser', 'moisturiser', 'sunscreen']],
  ['For your skin', ['serum', 'exfoliant', 'eye', 'mask']],
  ['For your hair', ['shampoo', 'conditioner', 'scalp', 'styling']],
  ['Finishing touches', ['lip', 'tool']],
]

function Shop({ ctx }: Props) {
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">What to buy.</h1>
        <p className="lede">Our shop opens soon. Until then, this is your list. It tells you what to look for on the label, so it works in any store.</p>
      </section>
      {SHELVES.map(([title, kinds]) => {
        const items = ctx.guide.shelf.filter((item) => kinds.includes(item.kind))
        return items.length ? (
          <section className="section" key={title}>
            <h2 className="display t-l">{title}</h2>
            {items.map((item) => (
              <div className="because" key={item.id}>
                <h3 className="display t-m">{cap(item.title)}</h3>
                <p className="small">{item.why}</p>
                {item.how && <p>{item.how}</p>}
                <ul className="steps">
                  <li>
                    <b>Look for</b>
                    <span>{cap(item.lookFor.join(', '))}</span>
                  </li>
                  <li>
                    <b>Skip</b>
                    <span>{cap(item.skip.join(', '))}</span>
                  </li>
                </ul>
              </div>
            ))}
          </section>
        ) : null
      })}
    </>
  )
}

function Bestie({ ctx, focus, onFocus }: Props) {
  const [occasion, setOccasion] = useState<OccasionId | null>(null)
  const [thread, setThread] = useState<{ me: boolean; text: string }[]>([])
  const [draft, setDraft] = useState('')
  const [thinking, setThinking] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const plan = occasion && planOccasion(ctx, occasion)

  const send = async (question: string) => {
    const text = question.trim()
    if (!text || thinking) return
    setDraft('')
    setThread((t) => [...t, { me: true, text }])
    let reply = ask(text, ctx).text
    // what the plan already answers stays on the device and costs nothing; only the rest goes to the language model
    if (reply === UNKNOWN) {
      setThinking(true)
      const result = await askModel(text, describe(ctx))
      setThinking(false)
      if (result.kind === 'ok') reply = result.value
      else if (result.kind === 'error') reply = result.message
    }
    setThread((t) => [...t, { me: false, text: reply }])
  }
  useEffect(() => {
    if (thread.length)
      void end.current?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      })
  }, [thread])

  return (
    <>
      <section className="section">
        <h1 className="display t-xl">Ask me anything.</h1>
        <div className="thread" aria-live="polite">
          {thread.map((m, i) =>
            m.me ? (
              <p className="mine" key={i}>
                {m.text}
              </p>
            ) : (
              <Say key={i} text={m.text} />
            ),
          )}
          {thinking && <p className="say">Thinking…</p>}
        </div>
        <div className="chips">
          {SUGGESTED.map((q) => (
            <button type="button" className="chip" key={q} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
        <form
          className="chips"
          style={{ flexWrap: 'nowrap' }}
          onSubmit={(e) => {
            e.preventDefault()
            void send(draft)
          }}
        >
          <input className="field" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Why is my skin…" aria-label="Your question" />
          <button type="submit" className="btn">
            Ask
          </button>
        </form>
        <p className="small">
          I answer from your plan first, on your phone. For anything else, your question and a short summary of your plan go to Google’s Gemini. Your photo
          never does.
        </p>
        <div ref={end} />
      </section>
      <section className="section">
        <h2 className="display t-l">Got plans?</h2>
        <div className="chips">
          {OCCASIONS.map((o) => (
            <button type="button" className="chip" key={o.id} aria-pressed={occasion === o.id} onClick={() => setOccasion(o.id)}>
              {o.label}
            </button>
          ))}
        </div>
      </section>
      {plan && (
        <section className="section swap" key={plan.id}>
          <h2 className="display t-m">{plan.headline}</h2>
          <p>
            <b>Hair.</b> {plan.hair}
          </p>
          <p className="label">Wear</p>
          <div className="row" style={{ gap: 12 }}>
            {plan.colours.map((c) => (
              <div className="tile" key={c.hex}>
                <Sq colour={c} picked={focus.hex === c.hex} onPick={onFocus} />
                <span>
                  <b>{c.name}.</b> {cap(c.wear)}
                </span>
              </div>
            ))}
          </div>
          <p className="label">Face</p>
          <ul className="dots">
            {plan.face.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
          <p className="label">Countdown</p>
          <ol className="steps">
            {plan.timeline.map((t) => (
              <li key={t.when}>
                <b>{t.when}</b>
                <span>{t.todo}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  )
}
