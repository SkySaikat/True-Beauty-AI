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
      <h1 className="display t-hero">One selfie. I’ll tell you what your skin and hair need.</h1>
      <p className="lede">
        What I notice, why it happens, what to do about it, and what to buy. Then the cut and colours that suit your
        face. Free.
      </p>
      <p className="say swap" key={line} aria-hidden="true">
        “{line}”
      </p>
      <div>
        <button type="button" className="btn" onClick={onStart}>
          Take my selfie
        </button>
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
      <h1 className="display t-xl">Before I look.</h1>
      <ul className="stack lede" style={{ gap: 10 }}>
        <li>I read your photo on this device. It isn’t uploaded.</li>
        <li>If you ask me to draw a new haircut on you, that one photo goes to an image model. I ask first, every time.</li>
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

/** The questions, with the photo's guesses already chosen. Every guess can be changed. */
export function Questions({ guess, onDone }: { guess: Partial<Answers>; onDone: (answers: Answers) => void }) {
  const [answers, setAnswers] = useState<Draft>(guess)
  const [index, setIndex] = useState(0)
  const question = QUESTIONS[index]!
  const value = answers[question.id]
  const chosen = Array.isArray(value) ? value : []
  const guessed = guess[question.id] !== undefined

  // QUESTIONS has one entry per key of Answers, so the last answer completes the object
  const next = (all: Draft) => (index === QUESTIONS.length - 1 ? onDone(all as Answers) : setIndex(index + 1))
  const pick = (option: string) => {
    if (!question.multi) {
      const all = { ...answers, [question.id]: option }
      setAnswers(all)
      return next(all)
    }
    setAnswers({ ...answers, [question.id]: chosen.includes(option) ? chosen.filter((v) => v !== option) : [...chosen, option] })
  }

  return (
    <div className="col stack" style={{ gap: 22 }}>
      <p className="label">
        {index + 1} of {QUESTIONS.length}
      </p>
      <h1 className="display t-l swap" key={question.id}>
        {question.ask}
      </h1>
      {guessed && (
        <p className="say">
          {question.multi ? 'I ticked what I noticed in your photo. Change anything I got wrong.' : 'My guess from your photo is marked. Tap it if I’m right, or pick another.'}
        </p>
      )}
      <div className="chips">
        {question.options.map((option) => (
          <button
            type="button"
            className="chip"
            key={option.value}
            aria-pressed={question.multi ? chosen.includes(option.value) : value === option.value}
            onClick={() => pick(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="chips" style={{ alignItems: 'center', gap: 20 }}>
        {question.multi && (
          <button type="button" className="btn" onClick={() => next({ ...answers, [question.id]: chosen })}>
            {chosen.length ? 'Next' : 'None of these'}
          </button>
        )}
        {index > 0 && (
          <button type="button" className="link" onClick={() => setIndex(index - 1)}>
            Back
          </button>
        )}
      </div>
    </div>
  )
}
