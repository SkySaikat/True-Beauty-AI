import { useEffect, useRef, useState } from 'react'
import { loadFaceModel, analyzePhoto } from '../analysis'
import { noticed, QUESTIONS } from '../advice'
import { fileToCanvas } from '../lib/photo'
import type { AnalysisResult, Answers, Pt, Reading } from '../types'
import { Say } from '../ui/bits'
import type { LiveHandle, LiveState } from '../ui/Stage'

export function Welcome({ line, onStart }: { line: string; onStart: () => void }) {
  return (
    <div className="col stack" style={{ gap: 22 }}>
      <h1 className="display t-hero">One selfie. I’ll tell you what your glow‑up is missing.</h1>
      <p className="lede">I tell you what your skin and hair need, then show you new haircuts and outfits on your own photo. Free.</p>
      <div>
        <button type="button" className="btn" onClick={onStart}>
          Take my selfie
        </button>
      </div>
      <p className="small">Your photo is read on your phone. It only leaves if you ask me to draw a picture.</p>
      <p className="say swap" key={line} aria-hidden="true">
        “{line}”
      </p>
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
      <h1 className="display t-xl">Before I look.</h1>
      <ul className="stack lede" style={{ gap: 10 }}>
        <li>I read your photo on your phone. It isn’t uploaded.</li>
        <li>If you ask to see a new haircut on you, that one photo goes to Google’s Gemini to draw it. I ask first.</li>
        <li>Questions I can’t answer from your plan go to Gemini as text. Your photo never goes with them.</li>
        <li>I don’t identify you, and I don’t keep face measurements.</li>
        <li>You can delete everything with one tap.</li>
      </ul>
      <label className="check">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
        I’m 18 or older
      </label>
      <div className="chips" style={{ alignItems: 'center', gap: 20 }}>
        <button type="button" className="btn" disabled={!adult} onClick={onCamera}>
          Open the camera
        </button>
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
      <div className="chips" style={{ alignItems: 'center', gap: 24 }}>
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
          <button type="button" className="btn" onClick={onRetry}>
            Take another
          </button>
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
  return (
    <div className="col stack" style={{ gap: 20 }}>
      <h1 className="display t-xl">Here’s what I notice.</h1>
      <div className="stack">
        {lines.slice(0, said).map((line, i) => (
          <Say key={line} text={line} onDone={i === said - 1 ? () => setTimeout(() => setSaid((n) => Math.max(n, i + 2)), 350) : undefined} />
        ))}
      </div>
      {said > lines.length && (
        <div className="swap">
          <button type="button" className="btn" onClick={onNext}>
            Next
          </button>
        </div>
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

  return (
    <div className="col stack" style={{ gap: 20 }}>
      <p className="label">
        Question {index + 1} of {QUESTIONS.length}
      </p>
      <div className="stack slide" style={{ gap: 20 }} key={question.id} data-dir={dir}>
        <h1 className="display t-l">
          {question.ask}
        </h1>
        {question.help && <p className="lede">{question.help}</p>}
        <div className={question.options.length > 5 ? 'options two' : 'options'}>
          {question.options.map((option) => (
            <button
              type="button"
              className="option"
              key={option.value}
              data-guess={isGuess(option.value)}
              aria-pressed={question.multi ? chosen.includes(option.value) : value === option.value}
              onClick={() => pick(option.value)}
            >
              <b>{option.label}</b>
              {option.hint && <span>{option.hint}</span>}
              {isGuess(option.value) && <em>{question.multi ? 'Seen in your photo' : why[question.id]}</em>}
            </button>
          ))}
        </div>
        {question.multi && why[question.id] && <p className="small">{why[question.id]}</p>}
      </div>
      <div className="chips" style={{ alignItems: 'center', gap: 20 }}>
        {question.multi ? (
          <button type="button" className="btn" onClick={() => next({ ...answers, [question.id]: chosen })}>
            {chosen.length ? 'Next' : 'None of these'}
          </button>
        ) : (
          typeof settled === 'string' && (
            <button type="button" className="btn" onClick={() => next(answers)}>
              {settled === guessed ? 'Yes, that’s right' : 'Next'}
            </button>
          )
        )}
        {question.unsure && (
          <button type="button" className="link" onClick={() => pick(typeof guessed === 'string' ? guessed : question.unsure!)}>
            {typeof guessed === 'string' ? 'I’m not sure, go with your guess' : 'I’m not sure'}
          </button>
        )}
        {index > 0 && (
          <button type="button" className="link" onClick={() => go(index - 1)}>
            Back
          </button>
        )}
      </div>
    </div>
  )
}
