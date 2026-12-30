import { useEffect, useRef, useState } from 'react'
import { loadFaceModel, analyzePhoto } from '../analysis'
import { QUESTIONS, scanLines } from '../advice'
import { fileToCanvas } from '../lib/photo'
import type { AnalysisResult, Answers, Pt, Reading } from '../types'
import { Say, Sq } from '../ui/bits'
import type { LiveHandle, LiveState } from '../ui/Stage'

export function Welcome({ line, onStart }: { line: string; onStart: () => void }) {
  return (
    <div className="col stack" style={{ gap: 22 }}>
      <h1 className="display t-hero">One selfie. The whole plan.</h1>
      <p className="lede">
        Your colours, your haircut, your skin routine, and what to do before tonight. Read from your own face, on your
        own phone. Free.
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
        <li>Your photo stays on this device. It is never uploaded.</li>
        <li>I read colour and shape. I don’t identify you, and I don’t keep face measurements.</li>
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

  const lines = scanLines(reading)
  const measured = [
    { name: 'Skin', hex: reading.skin.hex },
    { name: 'Eyes', hex: reading.eyes.hex },
    ...(reading.hair ? [{ name: 'Hair', hex: reading.hair.hex }] : []),
  ]
  return (
    <div className="col stack" style={{ gap: 20 }}>
      <h1 className="display t-xl">Here’s what I see.</h1>
      <div className="row" style={{ gap: 12, maxWidth: 360 }}>
        {measured.map((m) => (
          <div className="tile" key={m.name}>
            <Sq colour={{ name: `${m.name} ${m.hex}`, hex: m.hex, wear: '' }} />
            <span className="label">{m.name}</span>
          </div>
        ))}
      </div>
      <div className="stack">
        {lines.slice(0, said).map((line, i) => (
          <Say key={line} text={line} onDone={i === said - 1 ? () => setTimeout(() => setSaid((n) => Math.max(n, i + 2)), 350) : undefined} />
        ))}
      </div>
      {said > lines.length && (
        <div className="swap">
          <button type="button" className="btn" onClick={onNext}>
            Build my plan
          </button>
        </div>
      )}
    </div>
  )
}

export function Questions({ onDone }: { onDone: (answers: Answers) => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [index, setIndex] = useState(0)
  const question = QUESTIONS[index]!

  const pick = (value: string) => {
    const next = { ...answers, [question.id]: value }
    setAnswers(next)
    // QUESTIONS has one entry per key of Answers, so the last answer completes the object
    if (index === QUESTIONS.length - 1) onDone(next as Answers)
    else setIndex(index + 1)
  }

  return (
    <div className="col stack" style={{ gap: 22 }}>
      <p className="label">
        {index + 1} of {QUESTIONS.length}
      </p>
      <h1 className="display t-l swap" key={question.id}>
        {question.ask}
      </h1>
      <div className="chips">
        {question.options.map((option) => (
          <button type="button" className="chip" key={option.value} aria-pressed={answers[question.id] === option.value} onClick={() => pick(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      {index > 0 && (
        <div>
          <button type="button" className="link" onClick={() => setIndex(index - 1)}>
            Back
          </button>
        </div>
      )}
    </div>
  )
}
