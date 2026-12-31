import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { buildGuide, guessAnswers, photoSays } from './advice'
import { forget, loadSaved, save } from './lib/store'
import { transitionScreen } from './lib/theme'
import { FaceCrop, Home, TABS, type Tab } from './screens/Home'
import { Camera, Consent, Questions, Scan, Welcome } from './screens/Start'
import type { Answers, Colour, Pt, Reading, ZoneId } from './types'
import { DesignSwitch, ThemeToggle } from './ui/bits'
import { LiveView, PhotoView, SamplePortrait, Stage, type LiveHandle, type LiveState } from './ui/Stage'

type Screen = 'welcome' | 'consent' | 'camera' | 'scan' | 'questions' | 'home'

// What the bestie sounds like, shown before there is a photo. Each line comes with its colours.
const SAMPLES: { line: string; fields: [string, string, string] }[] = [
  { line: 'Your forehead and nose are shiny. Switch to a gel face wash.', fields: ['#C85A32', '#1F5A63', '#1B4D3E'] },
  { line: 'Flakes on your shoulders? Leave the shampoo on for five minutes.', fields: ['#6E2233', '#C9952B', '#1F5A63'] },
  { line: 'Dark marks fade faster with sunscreen every morning.', fields: ['#1B4D3E', '#C85A32', '#C9952B'] },
  { line: 'Your face is oval. Curtain bangs would suit you.', fields: ['#1F5A63', '#6E2233', '#C85A32'] },
]

export function App() {
  const saved = useMemo(loadSaved, [])
  const [screen, setScreen] = useState<Screen>(saved ? 'home' : 'welcome')
  const [photo, setPhoto] = useState(saved?.photo ?? '')
  const [reading, setReading] = useState<Reading | null>(saved?.reading ?? null)
  const [answers, setAnswers] = useState<Answers | null>(saved?.answers ?? null)
  const [mesh, setMesh] = useState<Pt[] | null>(null) // memory only: face geometry is never stored
  const [focus, setFocus] = useState<Colour | null>(null)
  const [tab, setTab] = useState<Tab>('skin')
  const [zones, setZones] = useState<ZoneId[]>([]) // the areas the finding in view is about
  const [away, setAway] = useState(false) // the photo has scrolled out of view
  const [liveState, setLiveState] = useState<LiveState>('starting')
  const [cameraError, setCameraError] = useState('')
  const [sample, setSample] = useState(0)
  const source = useRef<HTMLCanvasElement | null>(null)
  const live = useRef<LiveHandle>(null)
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    if (screen !== 'welcome' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setSample((s) => (s + 1) % SAMPLES.length), 2600)
    return () => clearInterval(timer)
  }, [screen])

  useEffect(() => void panel.current?.scrollTo(0, 0), [screen])

  useEffect(() => {
    const stage = document.querySelector('.stage')
    if (!stage) return
    const watch = new IntersectionObserver(([entry]) => setAway(!entry!.isIntersecting))
    watch.observe(stage)
    return () => watch.disconnect()
  }, [])

  const guide = useMemo(() => (reading && answers ? buildGuide(reading, answers) : null), [reading, answers])
  const picked = focus ?? guide?.palette.best[0]

  // everything that changes with a screen goes in together, so the old screen is captured whole
  const go = (apply: () => void) => transitionScreen(() => flushSync(apply))

  const onPhoto = (canvas: HTMLCanvasElement) => {
    source.current = canvas
    const url = canvas.toDataURL('image/jpeg', 0.85)
    go(() => {
      setPhoto(url)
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

  const fields: [string, string, string] =
    guide && picked && screen === 'home'
      ? [picked.hex, guide.palette.neutrals[0]!.hex, guide.palette.accents[0]!.hex]
      : reading
        ? [reading.hair?.hex ?? reading.eyes.hex, reading.skin.hex, reading.eyes.hex] // their own colouring
        : SAMPLES[sample]!.fields

  return (
    <div className="shell" data-screen={screen}>
      <header className="bar">
        <span className="brand">True Beauty</span>
        <DesignSwitch />
        <ThemeToggle />
      </header>

      <Stage fields={fields} mode={screen === 'camera' || screen === 'scan' ? 'live' : screen === 'home' && tab !== 'style' ? 'map' : 'nest'}>
        {screen === 'camera' && !cameraError ? (
          <LiveView ref={live} onState={setLiveState} onError={setCameraError} />
        ) : photo && screen !== 'welcome' && screen !== 'consent' ? (
          <PhotoView
            photo={photo}
            busy={screen === 'scan' && !reading}
            scan={screen === 'scan' && reading && mesh ? { mesh, points: reading.samplePoints } : undefined}
            zones={screen === 'home' && tab !== 'style' ? reading?.zones : undefined}
            active={zones}
          />
        ) : (
          <SamplePortrait />
        )}
      </Stage>

      <main className="panel" ref={panel}>
        {screen === 'welcome' && <Welcome line={SAMPLES[sample]!.line} onStart={() => go(() => setScreen('consent'))} />}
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
              if (reading && answers) save({ photo, reading, answers })
              go(() => setScreen(answers ? 'home' : 'questions'))
            }}
          />
        )}
        {screen === 'questions' && (
          <Questions
            guess={reading ? guessAnswers(reading) : {}}
            why={reading ? photoSays(reading) : {}}
            onDone={(a) => {
              if (reading) save({ photo, reading, answers: a })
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
            tab={tab}
            onTab={setTab}
            onZones={setZones}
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
                setScreen('welcome')
              })
            }}
          />
        )}
      </main>

      {screen === 'home' && photo && (
        <div className="strip" data-shown={away} inert={!away}>
          <strong>{TABS.find(([id]) => id === tab)?.[1]}</strong>
          <button type="button" className="me" aria-label="Back to my photo" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>
            <FaceCrop photo={photo} zones={reading?.zones ?? {}} />
          </button>
        </div>
      )}
    </div>
  )
}
