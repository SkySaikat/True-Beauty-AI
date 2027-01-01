import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { buildGuide, guessAnswers, photoSays } from './advice'
import { lookAt } from './lib/about'
import { changeScreen, smoothScroll, toTop } from './lib/scroll'
import { dayKey } from './lib/diary'
import { forget, loadSaved, save } from './lib/store'
import { Home, TABS, type Tab } from './screens/Home'
import { Camera, Consent, Questions, Scan, Welcome } from './screens/Start'
import type { Answers, Colour, Makeup, Pt, Reading, Wearing, ZoneId } from './types'
import { ThemeToggle } from './ui/bits'
import { LiveView, PhotoView, SamplePortrait, Stage, type LiveHandle, type LiveState } from './ui/Stage'

type Screen = 'welcome' | 'consent' | 'camera' | 'scan' | 'questions' | 'home'

// What the bestie sounds like, shown before there is a photo.
const SAMPLES = [
  'Your forehead and nose are shiny. Switch to a gel face wash.',
  'Flakes on your shoulders? Leave the shampoo on for five minutes.',
  'Dark marks fade faster with sunscreen every morning.',
  'Your face is oval. Curtain bangs would suit you.',
]

const READ: ZoneId[] = ['forehead', 'under-eyes', 'nose', 'left-cheek', 'right-cheek', 'chin', 'hair'] // the order the markers land in

export function App() {
  const saved = useMemo(loadSaved, [])
  const [screen, setScreen] = useState<Screen>(saved ? 'home' : 'welcome')
  const [photo, setPhoto] = useState(saved?.photo ?? '')
  const [made, setMade] = useState(saved?.made ?? '') // the local day the photo was taken; the diary dates its first entry with it
  const [mirrored, setMirrored] = useState(saved?.mirrored ?? false) // taken with the live camera, so left and right are swapped
  const [reading, setReading] = useState<Reading | null>(saved?.reading ?? null)
  const [answers, setAnswers] = useState<Answers | null>(saved?.answers ?? null)
  const [mesh, setMesh] = useState<Pt[] | null>(null) // memory only: face geometry is never stored
  const [focus, setFocus] = useState<Colour | null>(null)
  const [tab, setTab] = useState<Tab>('skin')
  const [makeup, setMakeup] = useState<Makeup>({})
  const [wearing, setWearing] = useState<Wearing>('done')
  const [liveState, setLiveState] = useState<LiveState>('starting')
  const [cameraError, setCameraError] = useState('')
  const [sample, setSample] = useState(0)
  const source = useRef<HTMLCanvasElement | null>(null)
  const live = useRef<LiveHandle>(null)
  const panel = useRef<HTMLElement>(null)
  const area = useRef<HTMLElement>(null) // the part of the face being read, named in the bar
  const me = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (screen !== 'welcome' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setSample((s) => (s + 1) % SAMPLES.length), 2600)
    return () => clearInterval(timer)
  }, [screen])

  useEffect(() => smoothScroll(panel.current!), [])

  const guide = useMemo(() => (reading && answers ? buildGuide(reading, answers) : null), [reading, answers])
  // the areas the plan has something to say about; steady between renders, so the photo is not measured again
  const marks = useMemo(() => [...new Set(guide?.findings.flatMap(lookAt))], [guide])
  const picked = focus ?? guide?.palette.best[0]

  // everything that changes with a screen goes in together, so the photo has one new place to glide to
  const go = (apply: () => void) => changeScreen(panel.current, () => flushSync(apply))

  const onPhoto = (canvas: HTMLCanvasElement) => {
    source.current = canvas
    const url = canvas.toDataURL('image/jpeg', 0.85)
    go(() => {
      setPhoto(url)
      setMirrored(canvas.dataset.mirrored === 'true')
      setMade(dayKey())
      setMakeup({})
      setReading(null)
      setMesh(null)
      setScreen('scan')
    })
  }

  const openCamera = () =>
    go(() => {
      setLiveState('starting')
      setCameraError('')
      setScreen('camera')
    })

  // while the person reads and answers, the photo waits in the corner
  const corner = screen === 'consent' || screen === 'questions'
  const onArea = (name: string) => {
    if (area.current) area.current.textContent = name
    if (me.current) me.current.dataset.lit = String(!!name)
  }

  return (
    <div className="shell" data-screen={screen} data-corner={corner}>
      <header className="bar">
        <span className="brand">True Beauty</span>
        {screen === 'home' && (
          <span className="bar-title" aria-hidden="true">
            {TABS.find(([id]) => id === tab)?.[1]}
            <small ref={area} />
          </span>
        )}
        <ThemeToggle />
      </header>

      <Stage live={screen === 'camera' && !cameraError} corner={corner}>
        {screen === 'camera' && !cameraError ? (
          <LiveView ref={live} onState={setLiveState} onError={setCameraError} />
        ) : photo && screen !== 'welcome' && screen !== 'consent' ? (
          <PhotoView
            photo={photo}
            mesh={mesh}
            busy={screen === 'scan' && !reading}
            points={screen === 'scan' ? reading?.samplePoints : undefined}
            zones={reading?.zones}
            marks={screen === 'home' ? marks : screen === 'scan' ? READ : undefined}
            follow={screen === 'home' ? tab : undefined}
            makeup={makeup}
            onWear={setWearing}
            onArea={onArea}
          />
        ) : (
          <SamplePortrait />
        )}
      </Stage>

      <main className="panel" ref={panel}>
        {screen === 'welcome' && <Welcome line={SAMPLES[sample]!} onStart={() => go(() => setScreen('consent'))} />}
        {screen === 'consent' && <Consent onCamera={openCamera} onPhoto={onPhoto} />}
        {screen === 'camera' && <Camera live={live} state={liveState} error={cameraError} onPhoto={onPhoto} onError={setCameraError} />}
        {screen === 'scan' && source.current && (
          <Scan
            source={source.current}
            reading={reading}
            onRead={(r, m) => {
              setReading(r)
              setMesh(m)
            }}
            onRetry={openCamera}
            // a retake keeps the answers already given
            onNext={() => {
              if (reading && answers) save({ photo, reading, answers, mirrored, made })
              go(() => setScreen(answers ? 'home' : 'questions'))
            }}
          />
        )}
        {screen === 'questions' && (
          <Questions
            guess={reading ? guessAnswers(reading) : {}}
            why={reading ? photoSays(reading) : {}}
            onDone={(a) => {
              if (reading) save({ photo, reading, answers: a, mirrored, made })
              go(() => {
                setAnswers(a)
                setScreen('home')
              })
            }}
          />
        )}
        {screen === 'home' && guide && reading && answers && picked && (
          <Home
            ctx={{ reading, answers, guide }}
            photo={photo}
            mirrored={mirrored}
            made={made}
            tab={tab}
            onTab={setTab}
            makeup={makeup}
            wearing={wearing}
            onMakeup={setMakeup}
            focus={picked}
            onFocus={setFocus}
            onRetake={openCamera}
            onReset={() => {
              forget()
              go(() => {
                setPhoto('')
                setReading(null)
                setAnswers(null)
                setFocus(null)
                setMakeup({})
                setMesh(null)
                setScreen('welcome')
              })
            }}
          />
        )}
      </main>

      {!corner && <button type="button" className="me" ref={me} aria-label="Back to my photo" onClick={toTop} />}
    </div>
  )
}
