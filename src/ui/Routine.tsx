import { useEffect, useState } from 'react'
import { clashes, dayKey, loadLog, owed, saveLog, streak, ticked, toggle, type Part } from '../lib/routine'
import type { BestieContext, Step } from '../types'
import { cap, Icon, Timer } from './bits'
import './routine.css'

type Routine = BestieContext['guide']['routine']

/** Re-renders when the local day turns, so a page left open overnight starts fresh. */
function useToday() {
  const [, setDay] = useState(() => dayKey(new Date()))
  useEffect(() => {
    const check = () => setDay(dayKey(new Date()))
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return new Date()
}

type StepsProps = { title: string; part: Part; steps: Step[]; done: string[]; onTick: (part: Part, id: string) => void; iceNote: string; warnings?: string[]; foot?: [string, string] }

function Steps({ title, part, steps, done, onTick, iceNote, warnings = [], foot }: StepsProps) {
  const count = owed(steps).filter((s) => done.includes(s.id)).length
  const total = owed(steps).length
  return (
    <div className="card routine" data-reveal="wait">
      <div className="routine-head">
        <h3 className="display t-l">{title}</h3>
        <p className="small">
          {count} of {total}
          {part === 'weekly' && ' this week'}
        </p>
      </div>
      {warnings.map((text) => (
        <p className="note" key={text}>
          <b>Not on the same night. </b>
          {text}
        </p>
      ))}
      <ol className="do">
        {steps.map((step, i) => {
          const on = done.includes(step.id)
          return (
            <li key={step.id} data-done={on || undefined}>
              <button type="button" role="checkbox" aria-checked={on} aria-label={`${step.title}, ${title.toLowerCase()}`} className="tick" onClick={() => onTick(part, step.id)}>
                <span>
                  <em aria-hidden="true">{i + 1}</em>
                  <Icon name="check" />
                </span>
              </button>
              <div>
                <p>
                  <b>{step.title}</b>
                </p>
                <p>{cap(step.product)}.</p>
                <p className="small">{step.why}</p>
                {step.seconds && <Timer seconds={step.seconds} title={step.title} />}
                {step.id === 'ice' && (
                  <p className="small" style={{ marginTop: 10 }}>
                    {iceNote}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {foot && (
        // both lines share one cell, so the swap cannot move anything
        <div className="routine-foot small" role="status">
          {foot.map((line, i) => (
            <p key={line} style={{ visibility: (count === total) === (i === 1) ? 'visible' : 'hidden' }}>
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

const runLine = (days: number) => (days === 0 ? 'Your first day starts here.' : days === 1 ? 'Day one done. Lovely.' : `${days} good days`) // not "in a row": one missed day is forgiven

/** The morning, night and weekly steps of the person's routine, with ticks and the streak. */
export function RoutineCards({ routine }: { routine: Routine }) {
  const now = useToday()
  const [log, setLog] = useState(loadLog)
  const onTick = (part: Part, id: string) => {
    const next = toggle(log, routine, part, id, new Date())
    saveLog(next)
    setLog(next)
  }
  const card = (part: Part) => ({ part, steps: routine[part], done: ticked(log, part, now), onTick, iceNote: routine.ice.skipIf })
  return (
    <>
      <p className="routine-run" role="status">
        <i aria-hidden="true" />
        {runLine(streak(log, now))}
      </p>
      <Steps title="Morning" {...card('am')} />
      <Steps title="Night" {...card('pm')} warnings={clashes(routine)} foot={['Tick each step as you go.', 'That’s tonight done. Rest well.']} />
      <Steps title="Each week" {...card('weekly')} />
    </>
  )
}
