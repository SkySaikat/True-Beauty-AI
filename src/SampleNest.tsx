import { useEffect, useState, type CSSProperties } from 'react'

// The sample person (Deep Autumn) from the approved prototype.
const PALETTE = ['#C85A32', '#1F5A63', '#1B4D3E', '#C9952B', '#6E2233']
const SKIN = '#B9805A'
const HAIR = '#2B1B14'
const STEP_MS = 2000

export function SampleNest() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setStep((s) => s + 1), STEP_MS)
    return () => clearInterval(timer)
  }, [])

  const colour = (offset: number) => PALETTE[(step + offset) % PALETTE.length]
  const vars = {
    '--field-1': colour(0),
    '--field-2': colour(1),
    '--field-3': colour(2),
    '--drape': colour(3),
    '--skin': SKIN,
    '--hair': HAIR,
  } as CSSProperties

  return (
    <div className="nest" style={vars} role="img" aria-label="A portrait framed by squares of colour that change">
      <i />
      <i />
      <i />
      <div className="portrait">
        <svg viewBox="0 0 300 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path className="hr" d="M78 150C70 56 230 56 222 150c10 80 18 140 28 190H50c10-50 18-110 28-190Z" />
          <path className="sk" d="M30 380c6-80 70-110 120-110s114 30 120 110Z" />
          <rect className="sk2" x="127" y="200" width="46" height="78" rx="18" />
          <ellipse className="sk" cx="150" cy="150" rx="58" ry="74" />
          <path className="hr" d="M152 74c-34 4-60 34-62 92-8-46 6-90 62-98Z" />
          <path className="hr" d="M148 74c34 4 60 34 62 92 8-46-6-90-62-98Z" />
          <path className="drape" d="M22 380c8-62 62-94 96-100 14 20 50 20 64 0 34 6 88 38 96 100Z" />
          <g fill="none" stroke="rgb(0 0 0 / .13)" strokeWidth="2" strokeLinecap="round">
            <path d="M82 304c20 26 28 50 30 76" />
            <path d="M218 304c-20 26-28 50-30 76" />
            <path d="M150 298c-2 30-2 56 0 82" />
          </g>
        </svg>
      </div>
    </div>
  )
}
