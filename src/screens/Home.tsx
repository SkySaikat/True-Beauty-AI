import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ask, describe, OCCASIONS, planOccasion, SUGGESTED, UNKNOWN } from '../advice'
import { lookAt } from '../lib/about'
import { askModel, renderLook } from '../lib/ai'
import { toTabTop } from '../lib/scroll'
import { shareCard } from '../lib/share'
import type { BasedOn, BestieContext, Box, Colour, Finding, Look, Makeup, OccasionId, ShelfItem, Wearing } from '../types'
import { inkOn } from '../lib/colour'
import { cap, Icon, Primary, Say, Sq } from '../ui/bits'
import { ColourTry } from '../ui/ColourTry'
import { Compare } from '../ui/Compare'
import { Diary } from '../ui/Diary'
import { RoutineCards } from '../ui/Routine'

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
  mirrored: boolean
  made: string
  tab: Tab
  onTab: (tab: Tab) => void
  makeup: Makeup
  wearing: Wearing
  onMakeup: (m: Makeup) => void
  focus: Colour
  onFocus: (c: Colour) => void
  onReset: () => void
  onRetake: () => void
}

export function Home(props: Props) {
  const { tab } = props
  const col = useRef<HTMLDivElement>(null)
  const sure = useRef<HTMLDialogElement>(null)
  const leaving = useRef<{ pane: HTMLElement; top: number } | null>(null)
  const index = TABS.findIndex(([id]) => id === tab)
  const first = useRef(true)

  const onTab = (id: Tab) => {
    const pane = col.current?.querySelector<HTMLElement>('.pane[data-on="true"]')
    leaving.current = pane && id !== tab ? { pane, top: pane.getBoundingClientRect().top } : null
    props.onTab(id)
  }
  useLayoutEffect(() => {
    const now = col.current!.querySelector<HTMLElement>('.pane[data-on="true"]')!
    if (!first.current) {
      now.parentElement!.dataset.first = 'false'
      now.style.translate = ''
      toTabTop(col.current!.closest('.panel'))
      // the page has jumped to the new tab's top: hold the old one where it was, so it fades in place
      const old = leaving.current
      if (old) old.pane.style.translate = `0 ${old.top - old.pane.getBoundingClientRect().top}px`
    }
    first.current = false
    // what a tab opens on is simply there; only what is scrolled to arrives
    for (const el of now.querySelectorAll<HTMLElement>('[data-reveal="wait"]')) {
      if (el.getBoundingClientRect().top < innerHeight) el.dataset.reveal = 'now'
    }
  }, [tab])
  useEffect(() => {
    const watch = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const el = entry.target as HTMLElement
          if (el.dataset.reveal === 'wait') el.dataset.reveal = 'in'
          watch.unobserve(el)
        }
      },
      { rootMargin: '0px 0px 80px' },
    )
    col.current!.querySelectorAll('[data-reveal]').forEach((el) => watch.observe(el))
    return () => watch.disconnect()
  }, [])

  const panes: Record<Tab, () => React.JSX.Element> = {
    skin: () => <Skin {...props} onTab={onTab} />,
    hair: () => <Hair {...props} onTab={onTab} />,
    try: () => <TryOn looks={props.ctx.guide.looks} photo={props.photo} zones={props.ctx.reading.zones} hair={props.ctx.guide.hair.colours} tops={props.ctx.guide.palette.best} />,
    style: () => <Style {...props} />,
    shop: () => <Shop {...props} />,
    bestie: () => <Bestie {...props} />,
  }

  return (
    <div className="col" ref={col}>
      <div className="tabs" style={{ '--tab': index, '--tabs': TABS.length } as CSSProperties}>
        <div className="tab-row" role="tablist" aria-label="Your plan">
          {TABS.map(([id, label]) => (
            <button type="button" role="tab" id={`tab-${id}`} aria-controls={`pane-${id}`} key={id} aria-selected={tab === id} onClick={() => onTab(id)}>
              {label}
            </button>
          ))}
          <span className="tab-pill" aria-hidden="true">
            <span>
              {TABS.map(([id, label]) => (
                <b key={id}>{label}</b>
              ))}
            </span>
          </span>
        </div>
      </div>
      {/* every tab stays mounted, so a change never shows an empty frame and drawn pictures, timers and the chat survive it */}
      <div className="panes" data-first="true">
        {TABS.map(([id]) => (
          <div role="tabpanel" className="pane" id={`pane-${id}`} aria-labelledby={`tab-${id}`} key={id} data-on={tab === id} inert={tab !== id}>
            {panes[id]()}
          </div>
        ))}
      </div>
      <footer className="foot">
        <button type="button" className="link" onClick={props.onRetake}>
          Retake my photo
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            // it erases the plan, the ticks and every diary photo, so it asks first
            sure.current!.returnValue = ''
            sure.current!.showModal()
          }}
        >
          Delete everything and start over
        </button>
        <dialog
          ref={sure}
          className="diary-ask card"
          aria-labelledby="sure-ask"
          onClose={() => {
            if (sure.current!.returnValue !== 'yes') return
            keepSendOk(false) // starting over takes back the yes to sending a photo, too
            props.onReset()
          }}
        >
          <p id="sure-ask">Delete your plan, your ticks and every diary photo? This can’t be undone.</p>
          <form method="dialog" className="actions">
            <button className="btn btn-slim btn-quiet" value="no">
              Keep it
            </button>
            <button className="btn btn-slim" value="yes">
              Delete everything
            </button>
          </form>
        </dialog>
      </footer>
    </div>
  )
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
const count = (n: number) => `${COUNT[n] ?? n} thing${n === 1 ? '' : 's'}`
const sentence = (titles: string[]) => cap(titles.map((t) => t.replace(/^./, (c) => c.toLowerCase())).join(', ')) + '.'

/** The part of a photo that holds `box` with some room around it, in the shape width / height = `shape`. `aspect` is the photo's own. */
function around(box: Box, aspect: number, shape: number): Box {
  const w = Math.min(1, shape / aspect, Math.max(box.w, (box.h * shape) / aspect) * 1.2)
  const h = (w * aspect) / shape
  return {
    x: Math.min(Math.max(box.x + box.w / 2 - w / 2, 0), 1 - w),
    y: Math.min(Math.max(box.y + box.h / 2 - h / 2, 0), 1 - h),
    w,
    h,
  }
}

/** The part of the person's own photo a finding is about, zoomed in. */
function Crop({ photo, box, aspect }: { photo: string; box: Box; aspect: number }) {
  const { x, y, w, h } = around(box, aspect, 1)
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

/** The box around the face, or with `hair` the whole head. */
function headBox(zones: BestieContext['reading']['zones'], hair: boolean): Box | undefined {
  const boxes = Object.entries(zones).flatMap(([id, box]) => (id === 'hair' && !hair ? [] : box))
  if (!boxes.length) return undefined
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

/** The person's face cropped from a photo, or with `hair` the whole head. */
export function FaceCrop({ photo, zones, hair = false }: { photo: string; zones: BestieContext['reading']['zones']; hair?: boolean }) {
  const aspect = useAspect(photo)
  const box = headBox(zones, hair)
  if (!aspect || !box) return <div className="crop"><img src={photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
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

/** A name on the left, what to know about it on the right. */
function Facts({ rows }: { rows: [name: string, text: string][] }) {
  return (
    <dl className="facts">
      {rows.map(([name, text]) => (
        <div key={name + text}>
          <dt>{name}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  )
}

function Bullets({ title, items, skip }: { title: string; items: string[]; skip?: boolean }) {
  return (
    <div className="group">
      <p className="label">{title}</p>
      <ul className={skip ? 'bullets skip' : 'bullets'}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

const SOURCE: Record<Finding['source'], string> = { both: 'In your photo', photo: 'In your photo', you: 'You told me' }

function FindingCard({
  f,
  photo,
  aspect,
  zones,
}: {
  f: Finding
  photo: string
  aspect: number
  zones: BestieContext['reading']['zones']
}) {
  const box = f.zones.map((z) => zones[z]).find(Boolean)
  // the three that matter most, and always the one that keeps upset skin safe; the rest is a tap away
  const first = f.todo.filter((t, i) => i < 3 || t.startsWith('Because your skin'))
  const more = f.todo.filter((t) => !first.includes(t))
  return (
    <article className={box ? 'finding card' : 'finding card plain'} data-zones={lookAt(f).join(' ')} data-reveal="wait">
      <div className="finding-top">
        {box && (aspect > 0 ? <Crop photo={photo} box={box} aspect={aspect} /> : <div className="crop" />)}
        <div>
          <p className="label">{SOURCE[f.source]}</p>
          <h2 className="display t-l">{f.title}</h2>
        </div>
      </div>
      <p>{f.because}</p>
      <div className="group">
        <p className="label">Do this</p>
        <ol className="do">
          {first.map((t) => (
            <li key={t}>
              <p>{t}</p>
            </li>
          ))}
        </ol>
      </div>
      <p className="small">{f.expect}</p>
      <details className="fold">
        <summary>
          More to do, use and skip <Icon name="down" />
        </summary>
        <div>
          <p className="small">{f.saw}</p>
          {more.length > 0 && <Bullets title="Also" items={more} />}
          {f.products.length > 0 && (
            <div className="group">
              <p className="label">Use</p>
              <Facts rows={f.products.map((p) => [cap(p.title), `${p.how ?? p.why} Look for: ${p.lookFor.join(', ')}.`])} />
            </div>
          )}
          {f.actives.length > 0 && (
            <div className="group">
              <p className="label">Ingredients that help</p>
              <Facts rows={f.actives.map((a) => [a.name, `${a.does} ${a.how}`])} />
            </div>
          )}
          <Bullets title="Skip" items={f.avoid} skip />
          {f.seeAPro && (
            <p className="note">
              <b>See a dermatologist.</b> {f.seeAPro}
            </p>
          )}
        </div>
      </details>
    </article>
  )
}

function Findings({ area, ctx, photo }: Props & { area: Finding['area'] }) {
  const aspect = useAspect(photo)
  const mine = ctx.guide.findings.filter((f) => f.area === area)
  return (
    <section className="findings">
      {mine.map((f) => (
        <FindingCard key={f.id} f={f} photo={photo} aspect={aspect} zones={ctx.reading.zones} />
      ))}
    </section>
  )
}

/** One part of the routine. A step that takes a set time carries its own timer. */
/** The way into the pictures, placed where it cannot be missed. */
function SeeItOnMe({ ctx, photo, onTab }: Props) {
  return (
    <button type="button" className="promo" onClick={() => onTab('try')}>
      <FaceCrop photo={photo} zones={ctx.reading.zones} hair />
      <span>
        <b className="display t-m">See a new haircut on your own face</b>
        <span className="small">
          I picked {ctx.guide.looks.length} looks for your {ctx.reading.faceShape.shape} face.
        </span>
      </span>
      <i className="spark">
        <Icon name="arrow" />
      </i>
    </button>
  )
}

function Skin(props: Props) {
  const { guide } = props.ctx
  const { routine } = guide
  const mine = guide.findings.filter((f) => f.area === 'skin')
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">
          {mine.length ? count(mine.length) : 'Your skin is'} <em>{mine.length ? 'your skin needs.' : 'in a good place.'}</em>
        </h1>
        <p className="lede">
          {mine.length ? `${sentence(mine.map((f) => f.title))}${mine.length > 1 ? ' Most important first.' : ''}` : 'Nothing to fix. The routine below keeps it that way.'}
        </p>
      </section>
      <SeeItOnMe {...props} />
      {mine.length > 0 && <Findings {...props} area="skin" />}
      <section className="section">
        <h2 className="display t-xl">Your routine.</h2>
        <p className="lede">Bring in one new product at a time.</p>
        <details className="fold" style={{ marginTop: -8 }}>
          <summary>
            How to test a new product <Icon name="down" />
          </summary>
          <div>
            <p>{guide.oneAtATime}</p>
          </div>
        </details>
        <RoutineCards routine={routine} />
        {/* with a time, the ice is a step of the morning; without one, the reason to leave it out still has to be said */}
        {!routine.ice.seconds && (
          <p className="note">
            {routine.ice.how} {routine.ice.skipIf}
          </p>
        )}
        <p className="small">This is everyday care, not medical advice. For anything that won’t settle, see a dermatologist.</p>
      </section>
      <Diary photo={props.photo} mirrored={props.mirrored} day={props.made} />
    </>
  )
}

type Drawn = { kind: 'drawing' } | { kind: 'off' } | { kind: 'error'; message: string }

const DRAWING = ['Sending your photo', 'Drawing the new look', 'Checking it still looks like you']

/** What is happening while a picture is drawn, a step at a time. */
function useDrawingStep(drawing: boolean) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    setStep(0)
    if (!drawing) return
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, DRAWING.length - 1)), 4000)
    return () => clearInterval(timer)
  }, [drawing])
  return DRAWING[step]!
}

// The person has agreed that their photo is sent to be drawn. The number changes whenever who receives it does,
// so an old yes never covers a new service.
const SEND_OK = 'tb.sendok2'
function readSendOk() {
  try {
    return localStorage.getItem(SEND_OK) === '1'
  } catch {
    return false
  }
}
function keepSendOk(ok: boolean) {
  try {
    if (ok) localStorage.setItem(SEND_OK, '1')
    else localStorage.removeItem(SEND_OK)
  } catch {
    // private browsing: the choice lasts for this visit only
  }
}

const focusInPlace = (el: HTMLElement | null) => el?.focus({ preventScroll: true })

// a haircut is shown as a portrait of the head
const HEAD_SHAPE = 4 / 5

type LookProps = { look: Look; photo: string; aspect: number; head?: Box; agreed: boolean; onAgree: () => void; hidden: boolean }

function LookCard({ look, photo, aspect, head, agreed, onAgree, hidden }: LookProps) {
  const [drawn, setDrawn] = useState<Drawn | null>(null)
  const [picture, setPicture] = useState<string>() // the last one drawn: it comes back if drawing another fails
  const [asking, setAsking] = useState(false)
  const drawing = drawn?.kind === 'drawing'
  const step = useDrawingStep(drawing)
  const hair = look.kind === 'hair'

  const draw = async () => {
    setAsking(false)
    setDrawn({ kind: 'drawing' })
    const result = await renderLook(photo, look.prompt)
    if (result.kind === 'ok') {
      setPicture(result.value)
      setDrawn(null)
    } else setDrawn(result.kind === 'not-connected' ? { kind: 'off' } : { kind: 'error', message: result.message })
  }
  // nothing is sent before a yes, and the question is asked where the finger is, so the page never moves
  const show = () => (agreed ? void draw() : setAsking(true))

  return (
    <article className="look" hidden={hidden}>
      <div className="pic">
        {/* a haircut keeps the framing, so one crop shows the same head twice; an outfit needs the whole picture */}
        <Compare
          before={photo}
          after={drawing ? undefined : picture}
          beforeLabel="You now"
          afterLabel={hair ? 'New look' : 'New outfit'}
          busy={drawing ? step : undefined}
          aspect={hair ? HEAD_SHAPE : aspect || 3 / 4}
          crop={hair && head && aspect ? around(head, aspect, HEAD_SHAPE) : undefined}
        />
      </div>
      <div className="stack" style={{ gap: 6, alignContent: 'start' }}>
        <h3 className="display t-m">{look.name}</h3>
        {/* trouble takes the place of the reason, which keeps its room, so the card never changes height */}
        <div className="same-place">
          <p className="small" style={drawn && !drawing ? { visibility: 'hidden' } : undefined}>
            {look.why}
          </p>
          {drawn && !drawing && (
            <p className="small trouble rise" role="alert">
              {drawn.kind === 'error' ? drawn.message : 'The picture maker isn’t switched on yet. Nothing was drawn. Try again later.'}
            </p>
          )}
        </div>
      </div>
      <div className="actions">
        {picture && !drawing ? (
          <>
            <button type="button" className="btn btn-quiet btn-slim" onClick={show}>
              Draw it again
            </button>
            <a className="link" href={picture} download={`${look.id}.jpg`}>
              Save picture
            </a>
          </>
        ) : (
          <Primary className="btn btn-slim" disabled={drawing || asking} onClick={show}>
            {drawing ? 'Drawing you…' : drawn ? 'Try again' : 'Show me'}
          </Primary>
        )}
      </div>
      {asking && (
        <div className="sheet rise" role="group" aria-label="Send your photo?" tabIndex={-1} ref={focusInPlace}>
          <p>This sends your photo to Cloudflare to draw it and, if that fails, to Google. Nothing else leaves your phone.</p>
          <div className="actions">
            <Primary
              className="btn btn-slim"
              onClick={() => {
                onAgree()
                void draw()
              }}
            >
              Draw it
            </Primary>
            <button type="button" className="link" onClick={() => setAsking(false)}>
              Not now
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

/** Looks drawn on the person's own photo by the image model. The photo leaves the device only after they agree. */
function TryOn({ looks, photo, zones, hair, tops }: { looks: Look[]; photo: string; zones: BestieContext['reading']['zones']; hair: Colour[]; tops: Colour[] }) {
  const [agreed, setAgreed] = useState(readSendOk)
  const first = (kind: Look['kind']) => looks.find((look) => look.kind === kind)?.id
  const [picked, setPicked] = useState({ hair: first('hair'), outfit: first('outfit') })
  const aspect = useAspect(photo)
  const agree = () => {
    setAgreed(true)
    keepSendOk(true)
  }

  return (
    <>
      <section className="section">
        <h1 className="display t-xl">
          Meet you, <em>with a new look.</em>
        </h1>
        <p className="lede">Pick one and I’ll draw it on your own photo in about 15 seconds. Your face and skin stay exactly as they are.</p>
      </section>
      <ColourTry photo={photo} hair={hair} tops={tops} />
      {(['hair', 'outfit'] as const).map((kind) => (
        <section className="section" key={kind}>
          <div className="group">
            <h2 className="display t-l">{kind === 'hair' ? 'Haircuts and colour' : 'Outfits in your colours'}</h2>
            <p className="small">
              {kind === 'hair'
                ? 'Drawn by AI. A real cut will sit a little differently, so show it to your stylist as a guide.'
                : 'Drawn by AI. Real fabric falls a little differently, so use it to judge the colour and the shape.'}
            </p>
          </div>
          <div className="chips along" role="group" aria-label={kind === 'hair' ? 'Haircuts' : 'Outfits'}>
            {looks
              .filter((look) => look.kind === kind)
              .map((look) => (
                <button type="button" className="chip" key={look.id} aria-pressed={look.id === picked[kind]} onClick={() => setPicked({ ...picked, [kind]: look.id })}>
                  {look.name}
                </button>
              ))}
          </div>
          {/* every look stays mounted, so a picture already drawn is still there when its name is chosen again */}
          {looks
            .filter((look) => look.kind === kind)
            .map((look) => (
              <LookCard key={look.id} look={look} photo={photo} aspect={aspect} head={headBox(zones, true)} agreed={agreed} onAgree={agree} hidden={look.id !== picked[kind]} />
            ))}
        </section>
      ))}
    </>
  )
}

function Hair(props: Props) {
  const { guide, answers, reading } = props.ctx
  const { hair } = guide
  const mine = guide.findings.filter((f) => f.area === 'hair')
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">
          {mine.length ? count(mine.length) : 'Your hair is'} <em>{mine.length ? 'your hair needs.' : 'in a good place.'}</em>
        </h1>
        <p className="lede">
          {mine.length ? `${sentence(mine.map((f) => f.title))} ` : ''}Your hair is {answers.hairTexture}, {answers.hairLength} and{' '}
          {answers.hairVolume === 'medium' ? 'medium in volume' : answers.hairVolume}.
        </p>
      </section>
      <SeeItOnMe {...props} />
      {mine.length > 0 && <Findings {...props} area="hair" />}
      <section className="section">
        <h2 className="display t-l">
          Everyday care <em>for {answers.hairTexture} hair.</em>
        </h2>
        <div className="card" data-reveal="wait">
          <Facts
            rows={[
              ['Wash', hair.care.washEvery],
              ['Detangle', hair.care.detangle],
              ['Dry', hair.care.dry],
            ]}
          />
          <Bullets title="Use" items={hair.care.use} />
          <Bullets title="Skip" items={hair.care.avoid} skip />
        </div>
        <p className="lede">{hair.tip}</p>
      </section>
      <section className="section">
        <h2 className="display t-l">
          Cuts for <em>your {reading.faceShape.shape} face.</em>
        </h2>
        <div className="card" data-reveal="wait">
          <Facts rows={[...hair.cuts.map((cut): [string, string] => [cut.name, cut.why]), ['Skip', hair.skip]]} />
        </div>
      </section>
      <section className="section">
        <h2 className="display t-l">Hair colours that suit you.</h2>
        <Shades colours={hair.colours} />
      </section>
    </>
  )
}

/** Colours with their names and where to wear them. */
function Shades({ colours, focus, onFocus }: { colours: Colour[]; focus?: Colour; onFocus?: (c: Colour) => void }) {
  return (
    <ul className="shades">
      {colours.map((c) => (
        <li key={c.hex}>
          <Sq colour={c} picked={focus?.hex === c.hex} onPick={onFocus} />
          <span>
            <b>{c.name}</b>
            <span className="small">{cap(c.wear)}</span>
          </span>
        </li>
      ))}
    </ul>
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

/** A colour that is painted on the person's own photo; a second tap takes it off. */
function Paint({ colour, on, onTap }: { colour: Colour; on: boolean; onTap: () => void }) {
  return (
    <button type="button" className="paint" aria-pressed={on} onClick={onTap}>
      <i style={{ background: colour.hex, color: inkOn(colour.hex) }}>
        <Icon name="check" />
      </i>
      {colour.name}
    </button>
  )
}

function Style({ ctx, focus, onFocus, makeup, wearing, onMakeup }: Props) {
  const { guide } = ctx
  const { palette } = guide
  const worn = [
    palette.lips.find((c) => c.hex === makeup.lip)?.name.concat(' on your lips'),
    makeup.blush === palette.blush.hex && `${palette.blush.name} on your cheeks`,
  ].filter(Boolean)
  // the advice, gathered under the reason it shares
  const reasons = new Map<string, [string, string][]>()
  for (const b of guide.basedOn) reasons.set(b.because, [...(reasons.get(b.because) ?? []), [TOPIC[b.topic], b.advice]])
  const [shared, setShared] = useState('')
  // the last tile stretches so the grid never ends on a gap
  const gap = (4 - ((palette.best.length + 3) % 4)) % 4

  return (
    <>
      <section className="section">
        <h1 className="display t-xl">
          Your colours, <em>{guide.seasonName}.</em>
        </h1>
        <p className="lede">{guide.tagline}</p>
      </section>
      <section className="section" style={{ paddingTop: 28 }}>
        <div className="group">
          <h2 className="display t-l">Try it on your face.</h2>
          <p className="small" role="status" style={{ minHeight: '2.9em' }}>
            {wearing === 'busy'
              ? 'Finding your lips and cheeks…'
              : wearing === 'failed'
                ? 'I couldn’t load the face reader. Check your connection, then tap the colour again.'
                : worn.length
                  ? `${worn.join(', ')}. Tap again to take it off.`
                  : 'Tap a colour and I’ll paint it on your photo.'}
          </p>
        </div>
        <div className="card">
          <div className="paints">
            <p className="label">Lips</p>
            <p className="label">Blush</p>
            {palette.lips.map((c) => (
              <Paint key={c.hex} colour={c} on={makeup.lip === c.hex} onTap={() => onMakeup({ ...makeup, lip: makeup.lip === c.hex ? undefined : c.hex })} />
            ))}
            <Paint
              colour={palette.blush}
              on={makeup.blush === palette.blush.hex}
              onTap={() => onMakeup({ ...makeup, blush: makeup.blush === palette.blush.hex ? undefined : palette.blush.hex })}
            />
          </div>
        </div>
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
        {/* the height of the longest description is kept, so choosing never moves the page */}
        <p className="reading small" aria-live="polite">
          <b>{focus.name}</b>
          {cap(focus.wear)}
        </p>
      </section>
      <section className="section" style={{ gap: 24 }}>
        <div className="group">
          <p className="label">Your neutrals</p>
          <Tiles colours={palette.neutrals} focus={focus} onFocus={onFocus} />
        </div>
        <div className="group">
          <p className="label">Your accents</p>
          <Tiles colours={palette.accents} focus={focus} onFocus={onFocus} />
        </div>
        <div className="group">
          <p className="label">Skip these near your face</p>
          <div className="row">
            {palette.avoid.map((c) => (
              <Sq key={c.hex} colour={c} skip />
            ))}
          </div>
        </div>
        <div className="actions">
          <Primary onClick={() => shareCard(guide).then(setShared, () => setShared('I couldn’t make the picture on this device.'))}>Share my colours</Primary>
          <span className="small" role="status">
            {shared}
          </span>
        </div>
      </section>
      <section className="section">
        <h2 className="display t-xl">
          What suits you, <em>and why.</em>
        </h2>
        {[...reasons].map(([because, rows]) => (
          <div className="card" key={because} data-reveal="wait">
            <h3 className="display t-m">{because}</h3>
            <Facts rows={rows} />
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
        <h1 className="display t-xl">
          What to buy, <em>in any store.</em>
        </h1>
        <p className="lede">Our shop opens soon. Until then, this is your list, with what to look for on the label.</p>
      </section>
      {SHELVES.map(([title, kinds]) => {
        const items = ctx.guide.shelf.filter((item) => kinds.includes(item.kind))
        return items.length ? (
          <section className="section" key={title}>
            <h2 className="display t-l">{title}</h2>
            {items.map((item) => (
              <article className="card" key={item.id} data-reveal="wait">
                <div>
                  <h3 className="display t-m">{cap(item.title)}</h3>
                  <p className="small">{item.why}</p>
                </div>
                <div className="group">
                  <p className="label">Look for</p>
                  <ul className="tags">
                    {item.lookFor.map((word) => (
                      <li key={word}>{cap(word)}</li>
                    ))}
                  </ul>
                </div>
                <p className="small">Skip: {item.skip.join(', ')}.</p>
                {item.how && (
                  <details className="fold">
                    <summary>
                      How to use it <Icon name="down" />
                    </summary>
                    <div>
                      <p>{item.how}</p>
                    </div>
                  </details>
                )}
              </article>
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
    const local = ask(text, ctx)
    let reply = local.text
    // what the plan answers for sure stays on the device and costs nothing; a guess or a blank goes to the language model
    if (reply === UNKNOWN || (local.loose && !SUGGESTED.includes(text))) {
      setThinking(true)
      const result = await askModel(text, describe(ctx))
      setThinking(false)
      if (result.kind === 'ok') reply = result.value
      else if (result.kind === 'error' && !local.loose) reply = result.message // a guess still beats an error message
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
        <h1 className="display t-xl">
          Ask me <em>anything.</em>
        </h1>
        <div className="thread" aria-live="polite">
          {thread.map((m, i) =>
            m.me ? (
              <p className="mine rise" key={i}>
                {m.text}
              </p>
            ) : (
              <Say key={i} text={m.text} className="say rise" />
            ),
          )}
          {thinking && <p className="say rise">Thinking…</p>}
        </div>
        <form
          className="ask-box"
          onSubmit={(e) => {
            e.preventDefault()
            void send(draft)
          }}
        >
          <input className="field" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Why is my skin…" aria-label="Your question" />
          <button type="submit" className="spark" aria-label="Ask">
            <Icon name="arrow" />
          </button>
        </form>
        <div className="thread-end" ref={end} />
        <div className="chips along">
          {SUGGESTED.map((q) => (
            <button type="button" className="chip" key={q} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
        <p className="small">
          I answer from your plan first, on your phone. For anything else, your question and a short summary of your plan go to Google’s Gemini. Your photo
          never does.
        </p>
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
        <section className="card rise" style={{ marginTop: 16, gap: 24 }} key={plan.id}>
          <h3 className="display t-l">{plan.headline}</h3>
          <div className="group">
            <p className="label">Hair</p>
            <p>{plan.hair}</p>
          </div>
          <div className="group">
            <p className="label">Wear</p>
            <Shades colours={plan.colours} focus={focus} onFocus={onFocus} />
          </div>
          <Bullets title="Face" items={plan.face} />
          <div className="group">
            <p className="label">Countdown</p>
            <Facts rows={plan.timeline.map((t) => [t.when, t.todo])} />
          </div>
        </section>
      )}
    </>
  )
}
