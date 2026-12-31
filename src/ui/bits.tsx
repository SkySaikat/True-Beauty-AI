import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { inkOn } from '../lib/colour'
import { currentDesign, currentTheme, DESIGNS, setDesign, toggleTheme } from '../lib/theme'
import type { Colour } from '../types'

/** A line from the bestie, arriving a word at a time. */
export function Say({ text, onDone, className = 'say' }: { text: string; onDone?: () => void; className?: string }) {
  const words = text.split(' ')
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(still ? words.length : 0)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    if (shown >= words.length) return void done.current?.()
    const timer = setTimeout(() => setShown(shown + 1), 42)
    return () => clearTimeout(timer)
  }, [shown, words.length])

  return (
    <p className={className} aria-label={text}>
      <span aria-hidden="true">{words.slice(0, shown).join(' ')}</span>
    </p>
  )
}

/** A square of colour you can pick. On a desktop, pointing at it is enough to try it on. */
export function Sq({ colour, picked, onPick, skip, style }: { colour: Colour; picked?: boolean; onPick?: (c: Colour) => void; skip?: boolean; style?: CSSProperties }) {
  const look = { background: colour.hex, color: inkOn(colour.hex), ...style }
  if (!onPick) return <span className={skip ? 'sq skip' : 'sq'} style={look} role="img" aria-label={colour.name} />
  return (
    <button
      type="button"
      className="sq"
      style={look}
      aria-label={colour.name}
      aria-pressed={picked}
      onClick={() => onPick(colour)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onPick(colour)}
    />
  )
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function Timer({ seconds, title }: { seconds: number; title: string }) {
  const [left, setLeft] = useState(seconds)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000)
    return () => clearInterval(timer)
  }, [running])

  useEffect(() => {
    if (left > 0 || !running) return
    setRunning(false)
    navigator.vibrate?.(250)
  }, [left, running])

  const done = left === 0
  return (
    <div className="timer">
      <p className="label">{title}</p>
      <output aria-live="off">{done ? 'Done.' : clock(left)}</output>
      <div className="track">
        <i style={{ width: `${(1 - left / seconds) * 100}%` }} />
      </div>
      <button
        type="button"
        className="btn"
        onClick={() => {
          if (done) setLeft(seconds)
          setRunning(done ? true : !running)
        }}
      >
        {done ? 'Go again' : running ? 'Pause' : left < seconds ? 'Keep going' : `Start ${clock(seconds)}`}
      </button>
    </div>
  )
}

/** Switches between the three designs being compared. */
export function DesignSwitch() {
  const [design, set] = useState(currentDesign)
  const row = useRef<HTMLDivElement>(null)

  // the pill is the whole row clipped to the chosen button, so it can change width as it glides
  const place = () => {
    const el = row.current!
    const chosen = el.querySelector<HTMLElement>('[aria-pressed="true"]')!
    const top = chosen.offsetTop + chosen.clientTop
    const left = chosen.offsetLeft + chosen.clientLeft
    el.style.setProperty('--pill-t', `${top}px`)
    el.style.setProperty('--pill-l', `${left}px`)
    el.style.setProperty('--pill-r', `${el.clientWidth - left - chosen.clientWidth}px`)
    el.style.setProperty('--pill-b', `${el.clientHeight - top - chosen.clientHeight}px`)
  }
  useLayoutEffect(place, [design])
  // first paint and window resizes place it without a glide
  useEffect(() => {
    const el = row.current!
    let frame = 0
    const settle = () => {
      el.classList.add('pill-still')
      place()
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => el.classList.remove('pill-still'))))
    }
    settle()
    void document.fonts.ready.then(place)
    addEventListener('resize', settle)
    return () => {
      removeEventListener('resize', settle)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className="designs pill-still" ref={row} role="group" aria-label="Design">
      {DESIGNS.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={d === design}
          onClick={() => {
            setDesign(d)
            set(d)
          }}
        >
          {d[0]!.toUpperCase() + d.slice(1)}
        </button>
      ))}
    </div>
  )
}

export function ThemeToggle() {
  const [theme, setTheme] = useState(currentTheme)
  return (
    <button
      type="button"
      className="toggle"
      aria-label={theme === 'night' ? 'Switch to day' : 'Switch to night'}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        // a keyboard press has no pointer position, so the new theme spreads from the button itself
        setTheme(toggleTheme(e.clientX || box.left + box.width / 2, e.clientY || box.top + box.height / 2))
      }}
    >
      <i />
    </button>
  )
}

/** "a gentle gel cleanser" reads as a sentence fragment; headings and sentence starts need a capital and no article. */
export const cap = (text: string) => text.replace(/^(an?|the) /i, '').replace(/^./, (c) => c.toUpperCase())
