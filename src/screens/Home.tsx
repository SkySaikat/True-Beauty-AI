import { useEffect, useRef, useState } from 'react'
import { ask, OCCASIONS, planOccasion, SUGGESTED } from '../advice'
import { shareCard } from '../lib/share'
import type { BestieContext, Colour, OccasionId, Step } from '../types'
import { cap, Say, Sq, Timer } from '../ui/bits'

const TABS = [
  ['you', 'You'],
  ['glow', 'Glow'],
  ['tonight', 'Tonight'],
  ['shelf', 'Shelf'],
  ['ask', 'Ask'],
] as const
type Tab = (typeof TABS)[number][0]

type Props = { ctx: BestieContext; focus: Colour; onFocus: (c: Colour) => void; onReset: () => void; onRetake: () => void }

export function Home(props: Props) {
  const [tab, setTab] = useState<Tab>('you')
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => void top.current?.scrollIntoView({ block: 'nearest' }), [tab])

  return (
    <div className="col" ref={top}>
      <div className="tabs" role="tablist" aria-label="Your plan">
        {TABS.map(([id, label]) => (
          <button type="button" role="tab" key={id} aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="swap" key={tab}>
        {tab === 'you' && <You {...props} />}
        {tab === 'glow' && <Glow {...props} />}
        {tab === 'tonight' && <Tonight {...props} />}
        {tab === 'shelf' && <Shelf {...props} />}
        {tab === 'ask' && <Ask {...props} />}
      </div>
    </div>
  )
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

function You({ ctx, focus, onFocus, onReset, onRetake }: Props) {
  const { guide, reading } = ctx
  const { palette, hair } = guide
  const [shared, setShared] = useState('')
  // the last tile stretches so the grid never ends on a gap
  const gap = (4 - ((palette.best.length + 3) % 4)) % 4
  const { samplePoints: _points, ...raw } = reading

  return (
    <>
      <section className="section">
        <p className="label">You are a</p>
        <h1 className="display t-hero">{guide.seasonName}</h1>
        <p className="lede">{guide.tagline}</p>
        <details>
          <summary className="link">How I know</summary>
          <p className="small" style={{ marginBlock: 10 }}>
            This is the reading I took from your photo. Your undertone is {reading.undertone}, your depth is {reading.depth}, your
            contrast is {reading.contrast}, and your face shape is {reading.faceShape.shape}.
          </p>
          <pre className="raw">{JSON.stringify(raw, null, 2)}</pre>
          <p className="small" style={{ marginBlock: 10 }}>
            Light changes what I see. If this doesn’t sound like you, take the photo again facing a window.
          </p>
          <button type="button" className="link" onClick={onRetake}>
            Retake my photo
          </button>
        </details>
      </section>

      <section className="section">
        <h2 className="display t-l">Wear these.</h2>
        <div className="mosaic">
          {palette.best.map((c, i) => (
            <Sq key={c.hex} colour={c} picked={focus.hex === c.hex} onPick={onFocus} style={i === palette.best.length - 1 && gap ? { gridColumn: `span ${gap + 1}`, aspectRatio: 'auto' } : undefined} />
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
        <p>
          <b>Jewellery.</b> {palette.metal}
        </p>
        <p className="label">Skip these near your face</p>
        <div className="row" style={{ maxWidth: 300 }}>
          {palette.avoid.map((c) => (
            <Sq key={c.hex} colour={c} skip />
          ))}
        </div>
        <div className="chips" style={{ alignItems: 'center', gap: 16 }}>
          <button type="button" className="btn" onClick={() => shareCard(guide).then(setShared, () => setShared('I couldn’t make the picture on this device.'))}>
            Share my colours
          </button>
          <span className="small" role="status">
            {shared}
          </span>
        </div>
      </section>

      <section className="section">
        <h2 className="display t-l">Your hair.</h2>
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
        <p>{hair.tip}</p>
      </section>

      <section className="section">
        <h2 className="display t-m">See the haircut on you.</h2>
        <p className="lede">Makeover pictures of your own face are part of Premium. It isn’t open yet.</p>
        <div>
          <button type="button" className="link" onClick={onReset}>
            Delete my photo and start over
          </button>
        </div>
      </section>
    </>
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

function Glow({ ctx }: Props) {
  const { routine } = ctx.guide
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">Your glow routine.</h1>
        <h2 className="display t-m">Morning</h2>
        <Steps steps={routine.am} />
      </section>
      <section className="section">
        <h2 className="display t-m">Night</h2>
        <Steps steps={routine.pm} />
      </section>
      <section className="section">
        <h2 className="display t-m">Ice</h2>
        <p>{routine.ice.how}</p>
        <Timer seconds={routine.ice.seconds} title="Ice your face" />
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

function Tonight({ ctx, focus, onFocus }: Props) {
  const [occasion, setOccasion] = useState<OccasionId | null>(null)
  const plan = occasion && planOccasion(ctx, occasion)
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">What’s the plan?</h1>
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
          <h2 className="display t-l">{plan.headline}</h2>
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
          <ul className="stack" style={{ gap: 8 }}>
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

function Shelf({ ctx }: Props) {
  return (
    <>
      <section className="section">
        <h1 className="display t-xl">Your shelf.</h1>
        <p className="lede">Our shop opens soon. Until then, take this list to any store. It is picked for your skin, not for a brand.</p>
      </section>
      {ctx.guide.shelf.map((item) => (
        <section className="section" key={item.id}>
          <h2 className="display t-m">{cap(item.title)}</h2>
          <p>{item.why}</p>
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
        </section>
      ))}
    </>
  )
}

function Ask({ ctx }: Props) {
  const [thread, setThread] = useState<{ me: boolean; text: string }[]>([])
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const send = (question: string) => {
    const text = question.trim()
    if (!text) return
    setDraft('')
    setThread((t) => [...t, { me: true, text }, { me: false, text: ask(text, ctx).text }])
  }
  useEffect(() => void end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), [thread])

  return (
    <section className="section">
      <h1 className="display t-xl">Ask me anything.</h1>
      <div className="thread" aria-live="polite">
        {thread.map((m, i) => (m.me ? <p className="me" key={i}>{m.text}</p> : <Say key={i} text={m.text} />))}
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
          send(draft)
        }}
      >
        <input className="field" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What should I wear to…" aria-label="Your question" />
        <button type="submit" className="btn">
          Ask
        </button>
      </form>
      <p className="small">I answer from your reading, on this device. Open-ended chat arrives with Premium.</p>
      <div ref={end} />
    </section>
  )
}
