import { useEffect, useRef, useState, type ComponentProps, type CSSProperties } from 'react'
import { inkOn } from '../lib/colour'
import { currentTheme, toggleTheme } from '../lib/theme'
import type { Colour } from '../types'

const PATHS = {
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  down: 'M6 9l6 6 6-6',
  play: 'M9 6v12l9-6z',
  pause: 'M9 6v12M15 6v12',
  redo: 'M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4',
  save: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2',
  picture: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 16l5-5 5 5 2-2 4 4M15.5 9h.01',
  chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  face: 'M12 3c4 0 6.5 3 6.5 7.5S15.5 21 12 21s-6.5-6-6.5-10.5S8 3 12 3zM9.5 10.5h.01M14.5 10.5h.01M10 15.5c1.2.8 2.8.8 4 0',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
}

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** The one primary button: an ink capsule with the arrow in its spark. */
export function Primary({ children, ...rest }: ComponentProps<'button'>) {
  return (
    <button type="button" className="btn" {...rest}>
      {children}
      <i className="spark">
        <Icon name="arrow" />
      </i>
    </button>
  )
}

/** A line from the bestie, arriving a word at a time. Its full height is held from the start, so nothing under it moves. */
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
      <span aria-hidden="true">
        {words.slice(0, shown).join(' ')} <span style={{ visibility: 'hidden' }}>{words.slice(shown).join(' ')}</span>
      </span>
    </p>
  )
}

/** A field of colour you can pick. On a desktop, pointing at it is enough to read about it. */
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
    >
      <Icon name="check" />
    </button>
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
    <div className="timer" role="group" aria-label={title}>
      <button
        type="button"
        className="round"
        aria-label={`${done ? 'Go again' : running ? 'Pause' : left < seconds ? 'Keep going' : 'Start'}: ${title}`}
        onClick={() => {
          if (done) setLeft(seconds)
          setRunning(done ? true : !running)
        }}
      >
        <Icon name={done ? 'redo' : running ? 'pause' : 'play'} />
      </button>
      <output aria-live="off">{clock(left)}</output>
      <span className="track">
        <i style={{ transform: `scaleX(${1 - left / seconds})` }} />
      </span>
      <span className="small" role="status">
        {done ? 'Done' : ''}
      </span>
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
