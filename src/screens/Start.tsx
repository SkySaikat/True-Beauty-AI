import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { loadFaceModel, analyzePhoto } from '../analysis'
import { noticed, QUESTIONS } from '../advice'
import { fileToCanvas } from '../lib/photo'
import type { AnalysisResult, Answers, Pt, Reading } from '../types'
import { cap, Icon, Primary, Say } from '../ui/bits'
import type { LiveHandle, LiveState } from '../ui/Stage'

export function Welcome({ line, onStart }: { line: string; onStart: () => void }) {
  return (
    <div className="col stack" style={{ gap: 20 }}>
      <h1 className="display t-hero">
        One selfie. <em>I’ll tell you what your glow‑up is missing.</em>
      </h1>
      <p className="lede">What your skin and hair need, then new haircuts and outfits on your own photo. Free.</p>
      <div>
        <Primary onClick={onStart}>Take my selfie</Primary>
      </div>
      <p className="small">Your photo is read on your phone. It only leaves if you ask me to draw a picture.</p>
      <div className="group" style={{ marginTop: 20, minHeight: 84 }} aria-hidden="true">
        <p className="label">The kind of thing I say</p>
        <p className="lede rise" key={line}>
          {line}
        </p>
      </div>
    </div>
  )
}

function PhotoPicker({ onPhoto, onError, children }: { onPhoto: (c: HTMLCanvasElement) => void; onError: (m: string) => void; children: string }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="link" onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) fileToCanvas(file).then(onPhoto, (error: Error) => onError(error.message))
        }}
      />
    </>
  )
}

export function Consent({ onCamera, onPhoto }: { onCamera: () => void; onPhoto: (c: HTMLCanvasElement) => void }) {
  const [adult, setAdult] = useState(false)
  const [error, setError] = useState('')
  // the model is a few megabytes: start fetching it while the person reads
  useEffect(() => void loadFaceModel().catch(() => {}), [])

  return (
    <div className="col stack" style={{ gap: 20 }}>
      <h1 className="display t-xl">
        Before I look, <em>five promises.</em>
      </h1>
      <ul className="promises">
        <li>
          <Icon name="phone" />I read your photo on your phone. It isn’t uploaded.
        </li>
        <li>
          <Icon name="picture" />
          If you ask to see a new haircut on you, that one photo goes to Cloudflare to draw it and, if that fails, to Google. I ask first.
        </li>
        <li>
          <Icon name="chat" />
          Questions I can’t answer from your plan go to Gemini as text. Your photo never goes with them.
        </li>
        <li>
          <Icon name="face" />I don’t identify you, and I don’t keep face measurements.
        </li>
        <li>
          <Icon name="bin" />
          You can delete everything with one tap.
        </li>
      </ul>
      <label className="check">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
        I’m 18 or older
      </label>
      <div className="actions">
        <Primary disabled={!adult} onClick={onCamera}>
          Open the camera
        </Primary>
        {adult && <PhotoPicker onPhoto={onPhoto} onError={setError}>Use a photo instead</PhotoPicker>}
      </div>
      <p role="alert" className="small">
        {error}
      </p>
    </div>
  )
}

const HINTS: Record<LiveState, string> = {
  starting: 'Opening your camera…',
  'no-face': 'Find your face in the frame.',
  'come-closer': 'Come a little closer.',
  'move-back': 'Back up a touch.',
  centre: 'Centre your face.',
  'more-light': 'Find more light. Face a window.',
  'hold-level': 'Keep your head level.',
  ready: 'That’s it. Hold still.',
}

export function Camera({ live, state, error, onPhoto, onError }: { live: React.RefObject<LiveHandle | null>; state: LiveState; error: string; onPhoto: (c: HTMLCanvasElement) => void; onError: (m: string) => void }) {
  return (
    <div className="col stack" style={{ gap: 18 }}>
      <h1 className="display t-xl" aria-live="polite">
        {error ? 'No camera.' : HINTS[state]}
      </h1>
      <p className="lede">{error || 'Hair off your face, no filters. Daylight reads best.'}</p>
      <div className="actions" style={{ columnGap: 28 }}>
        {!error && (
          <button
            type="button"
            className="shutter"
            aria-label="Take the photo"
            disabled={state === 'starting'}
            onClick={() => {
              const shot = live.current?.capture()
              if (shot) onPhoto(shot)
            }}
          />
        )}
        <PhotoPicker onPhoto={onPhoto} onError={onError}>Use a photo instead</PhotoPicker>
      </div>
    </div>
  )
}

const PROBLEMS: Record<Exclude<AnalysisResult['kind'], 'ok' | 'poor-photo'>, string> = {
  'no-face': 'I can’t find a face in that one. Face the camera, with your whole face in the frame.',
  'many-faces': 'I see more than one face. I need just you for this.',
}

/** Runs the reading on the photo, then says what was measured. */
export function Scan({ source, reading, onRead, onRetry, onNext }: { source: HTMLCanvasElement; reading: Reading | null; onRead: (reading: Reading, mesh: Pt[]) => void; onRetry: () => void; onNext: () => void }) {
  const [problem, setProblem] = useState('')
  const [said, setSaid] = useState(1)
  const hold = useRef(0)
  useEffect(() => () => clearTimeout(hold.current), [])
  const read = useRef(onRead)
  read.current = onRead

  useEffect(() => {
    let stale = false
    analyzePhoto(source).then(
      (result) => {
        if (stale) return
        if (result.kind === 'ok') read.current(result.reading, result.mesh)
        else setProblem(result.kind === 'poor-photo' ? result.reason : PROBLEMS[result.kind])
      },
      (error: unknown) => !stale && setProblem(error instanceof Error ? error.message : 'Something went wrong reading that photo.'),
    )
    return () => {
      stale = true
    }
  }, [source])

  if (problem) {
    return (
      <div className="col stack" style={{ gap: 18 }}>
        <h1 className="display t-xl">Let’s try that again.</h1>
        <p className="lede">{problem}</p>
        <div>
          <Primary onClick={onRetry}>Take another</Primary>
        </div>
      </div>
    )
  }
  if (!reading) {
    return (
      <div className="col stack">
        <h1 className="display t-xl">Reading your face…</h1>
        <p className="lede">Finding 478 points, then sampling your skin, eyes and hair.</p>
      </div>
    )
  }

  const lines = noticed(reading)
  const now = Math.min(said, lines.length) - 1
  return (
    <div className="col stack" style={{ gap: 20 }}>
      <p className="label">
        What I notice, {now + 1} of {lines.length}
      </p>
      <h1 className="display naming" aria-live="polite">
        {/* each one stays up long enough to read before the next */}
        <Say key={lines[now]} text={lines[now]!} onDone={() => (hold.current = window.setTimeout(() => setSaid((n) => Math.max(n, now + 2)), 1300))} />
      </h1>
      <div>
        <Primary onClick={onNext}>{said > lines.length ? 'Next' : 'Skip ahead'}</Primary>
      </div>
      {now > 0 && (
        <ul className="so-far">
          {lines.slice(0, now).map((line) => (
            <li className="rise" key={line}>
              {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type Draft = Partial<Record<keyof Answers, string | string[]>>

/** The questions. Where the photo gave an answer it is boxed with the reason under it; one tap confirms or changes it. */
export function Questions({ guess, why, onDone }: { guess: Partial<Answers>; why: Partial<Record<keyof Answers, string>>; onDone: (answers: Answers) => void }) {
  const [answers, setAnswers] = useState<Draft>(guess)
  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState(0) // which way the question came in
  const [reach, setReach] = useState(0) // the furthest question seen: a guess is only filled in once the person has been past it
  // a tapped answer fills before the next question; `was` keeps the button row still meanwhile
  const [held, setHeld] = useState<{ was: Draft[keyof Answers] } | null>(null)
  const hold = useRef(0)
  useEffect(() => () => clearTimeout(hold.current), [])
  const question = QUESTIONS[index]!
  const value = answers[question.id]
  const chosen = Array.isArray(value) ? value : []
  const guessed = guess[question.id]
  const settled = held ? held.was : value
  const isGuess = (option: string) => (Array.isArray(guessed) ? (guessed as string[]).includes(option) : guessed === option)

  // QUESTIONS has one entry per key of Answers, so the last answer completes the object
  // every way forward goes through here, so an answer is never left out of the plan
  const go = (to: number) => {
    clearTimeout(hold.current)
    setHeld(null)
    setDir(Math.sign(to - index))
    setReach(Math.max(reach, to))
    setIndex(to)
  }
  const next = (all: Draft) => {
    clearTimeout(hold.current)
    setAnswers(all)
    if (index === QUESTIONS.length - 1) onDone(all as Answers)
    else go(index + 1)
  }
  const pick = (option: string) => {
    if (!question.multi) {
      const all = { ...answers, [question.id]: option }
      clearTimeout(hold.current) // a second tap during the hold wins
      setAnswers(all)
      setHeld((h) => h ?? { was: value })
      hold.current = window.setTimeout(() => next(all), 180)
      return
    }
    setAnswers({ ...answers, [question.id]: chosen.includes(option) ? chosen.filter((v) => v !== option) : [...chosen, option] })
  }

  const isChosen = (option: string) => {
    if (question.multi) return chosen.includes(option)
    const onlyProposed = isGuess(option) && !held && index >= reach
    return value === option && !onlyProposed
  }
  const far = (index + 1) / QUESTIONS.length

  return (
    <div className="col stack" style={{ gap: 20 }}>
      <div className="asking">
        <button type="button" className="round" aria-label="Back" disabled={index === 0} style={{ opacity: index ? 1 : 0.35 }} onClick={() => go(index - 1)}>
          <Icon name="back" />
        </button>
        <div className="progress" aria-hidden="true">
          <i style={{ transform: `scaleX(${far})` }} />
          <b style={{ transform: `translateX(${(far - 1) * 100}%)` }} />
        </div>
        <p className="small" aria-label={`Question ${index + 1} of ${QUESTIONS.length}`}>
          {index + 1} / {QUESTIONS.length}
        </p>
      </div>
      <div className="stack turn" style={{ gap: 20, '--from': `${dir * 20}px` } as CSSProperties} key={question.id}>
        <div className="group">
          <h1 className="display t-l">{question.ask}</h1>
          {question.help && <p className="small">{question.help}</p>}
        </div>
        <div className={question.options.length > 5 ? 'options two' : 'options'}>
          {question.options.map((option) => (
            <button
              type="button"
              className="option"
              key={option.value}
              data-guess={isGuess(option.value)}
              aria-pressed={isChosen(option.value)}
              onClick={() => pick(option.value)}
            >
              <b>{option.label}</b>
              {option.hint && <span className="hint">{option.hint}</span>}
              <span className="tick">
                <Icon name="check" />
              </span>
              {isGuess(option.value) && (
                <em>{question.multi ? 'Seen in your photo' : `Based on your photo, I think this is you. ${cap((why[question.id] ?? '').replace('Based on your photo: ', ''))}`}</em>
              )}
            </button>
          ))}
        </div>
        {question.multi && why[question.id] && <p className="small">{why[question.id]}</p>}
      </div>
      <div className={question.options.length > 5 ? 'actions answer-bar' : 'actions'}>
        {question.multi ? (
          <Primary onClick={() => next({ ...answers, [question.id]: chosen })}>{chosen.length ? 'Next' : 'None of these'}</Primary>
        ) : (
          typeof settled === 'string' && <Primary onClick={() => next(answers)}>{settled === guessed ? 'Yes, that’s right' : 'Next'}</Primary>
        )}
        {question.unsure && (
          <button type="button" className="link" onClick={() => pick(typeof guessed === 'string' ? guessed : question.unsure!)}>
            {typeof guessed === 'string' ? 'Not sure, go with your guess' : 'I’m not sure'}
          </button>
        )}
      </div>
    </div>
  )
}
