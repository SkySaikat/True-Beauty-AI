import { useEffect, useRef, useState } from 'react'
import { findMesh } from '../analysis'
import { dayKey, eyeTransform, HEIGHT, updateDiary, WIDTH, withPhoto, type Entry } from '../lib/diary'
import { fileToCanvas } from '../lib/photo'
import { Compare } from './Compare'
import './diary.css'

const NO_FACE = 'I couldn’t find your face in that one, so I didn’t save it. Face the window, look straight ahead and try again.'
const NO_READER = 'I couldn’t line that photo up just now. Check your connection and try again.'

/** The picture turned, sized and cropped so the eyes sit where they do in every other entry; null without a face. */
async function lineUp(src: string, mirrored = false): Promise<string | null> {
  const img = new Image()
  img.src = src
  await img.decode()
  if (mirrored) {
    // a live-camera selfie is saved as a mirror; later photos are not, so it is turned back before the two are compared
    const flip = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight })
    const ctx = flip.getContext('2d')!
    ctx.setTransform(-1, 0, 0, 1, flip.width, 0)
    ctx.drawImage(img, 0, 0)
    img.src = flip.toDataURL('image/jpeg', 0.92)
    await img.decode()
  }
  const mesh = await findMesh(img)
  if (!mesh) return null
  // the middle of each eye, from its two corners: they stay put when the eyes look around
  const eye = (a: number, b: number) => ({
    x: ((mesh[a]!.x + mesh[b]!.x) / 2) * img.naturalWidth,
    y: ((mesh[a]!.y + mesh[b]!.y) / 2) * img.naturalHeight,
  })
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#F3E4E0' // shows only where the photo does not reach
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.setTransform(...eyeTransform(eye(33, 133), eye(362, 263)))
  ctx.drawImage(img, 0, 0)
  return canvas.toDataURL('image/jpeg', 0.9)
}

function name(day: string) {
  if (day === dayKey()) return 'Today'
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: y === new Date().getFullYear() ? undefined : 'numeric',
  })
}

const ofDay = (day: string) => (day === dayKey() ? 'today’s photo' : `the ${name(day)} photo`)

type Asking = { replace: Entry } | { remove: string }

/** Dated photos of the person, kept on this device only, lined up so change over weeks can be seen. No scores. */
export type DiaryProps = { photo: string; mirrored: boolean; day: string } // day: when the plan's photo was taken, '' if not known

export function Diary({ photo, mirrored, day }: DiaryProps) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [kept, setKept] = useState(true)
  const [busy, setBusy] = useState(true)
  const [trouble, setTrouble] = useState('')
  const [picked, setPicked] = useState<string[]>([]) // the two being compared, the one chosen longest ago first
  const [asking, setAsking] = useState<Asking | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const gone = useRef(false) // unmounted: nothing may be written after "delete everything"

  // the screen changes at once; storage follows, and if it will not keep them the photos still work for this visit
  const apply = (change: (list: Entry[]) => Entry[]) => {
    setEntries(change)
    void updateDiary((list) => change(list ?? [])).then((saved) => setKept(saved !== false))
  }

  useEffect(() => {
    let stale = false
    gone.current = false
    void (async () => {
      const stored = await updateDiary((list) => list)
      if (stale) return
      if (stored === false) setKept(false)
      if (Array.isArray(stored)) setEntries(stored)
      else if (day) {
        // the plan's own photo starts the diary; a list emptied by hand stays empty
        const image = await lineUp(photo, mirrored).catch(() => undefined)
        if (stale) return
        if (image) {
          const first = { day, image }
          setEntries([first])
          const saved = await updateDiary((list) => (Array.isArray(list) ? list : [first]))
          if (!stale) setKept(saved !== false)
        } else setTrouble(image === null ? 'I couldn’t find your face in your plan’s photo. Add today’s photo to start.' : NO_READER)
      }
      setBusy(false)
    })()
    return () => {
      stale = true
      gone.current = true
    }
  }, [photo, mirrored, day])

  useEffect(() => {
    if (!asking) return
    dialog.current!.returnValue = ''
    dialog.current!.showModal()
  }, [asking])

  const put = (entry: Entry) => {
    apply((list) => withPhoto(list, entry))
    setPicked([])
  }

  const take = async (file: File) => {
    setBusy(true)
    setTrouble('')
    try {
      const canvas = await fileToCanvas(file)
      const image = await lineUp(canvas.toDataURL('image/jpeg', 0.92)).catch(() => undefined)
      if (gone.current) return
      if (!image) setTrouble(image === null ? NO_FACE : NO_READER)
      else {
        const entry = { day: dayKey(), image }
        if (entries.some((e) => e.day === entry.day)) setAsking({ replace: entry })
        else put(entry)
      }
    } catch (error) {
      setTrouble((error as Error).message)
    }
    setBusy(false)
  }

  const answered = () => {
    if (dialog.current!.returnValue === 'yes' && asking) {
      if ('replace' in asking) put(asking.replace)
      else {
        apply((list) => list.filter((e) => e.day !== asking.remove))
        add.current!.focus() // the link that was pressed is about to go
      }
    }
    setAsking(null)
  }

  // two to compare: what was tapped, filled up with the first and the latest
  const have = new Set(entries.map((e) => e.day))
  const order = picked.filter((day) => have.has(day))
  for (const e of [entries[0], entries.at(-1), entries.at(-2)]) {
    if (e && order.length < 2 && !order.includes(e.day)) order.push(e.day)
  }
  const pair = entries.filter((e) => order.includes(e.day))
  const [before, after] = pair

  const line = busy ? 'Lining up your photo…'
    : trouble
    || (!kept ? 'This browser can’t keep photos, so they’ll be gone when you leave.'
    : entries.length === 1 ? 'Add another in two weeks. Skin changes slowly, so give it time.'
    : entries.length ? 'Tap a photo to compare it. Drag the line to see then and now.'
    : 'Add a photo to start your diary.')

  return (
    <section className="section diary">
      <h2 className="display t-l">Same you,<br /><em>week by week.</em></h2>
      <p className="lede">Your photos, lined up eye to eye so you can see your own change. They stay on this phone.</p>

      <div className="diary-frame">
        {before && <Compare before={before.image} after={after?.image} beforeLabel={name(before.day)} afterLabel={after ? name(after.day) : ''} aspect={WIDTH / HEIGHT} drift />}
      </div>

      <ul className="diary-days" aria-label="Photos to compare">
        {entries.map((e) => (
          <li key={e.day}>
            <button type="button" aria-pressed={order.includes(e.day)} onClick={() => !order.includes(e.day) && setPicked([order[1]!, e.day])}>
              <img src={e.image} alt="" />
              <span>{name(e.day)}</span>
            </button>
          </li>
        ))}
      </ul>

      <p className={trouble ? 'small diary-line trouble' : 'small diary-line'} role="status">{line}</p>

      <div>
        <button ref={add} type="button" className="btn" aria-disabled={busy} onClick={() => !busy && input.current!.click()}>Add today’s photo</button>
        <input
          ref={input} type="file" accept="image/*" capture="user" hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void take(file)
          }}
        />
      </div>

      <div className="diary-remove">
        {pair.map((e) => (
          <button key={e.day} type="button" className="link" onClick={() => setAsking({ remove: e.day })}>Remove {ofDay(e.day)}</button>
        ))}
      </div>

      <p className="small">Light changes how skin looks from one day to the next. The same spot by a window gives the fairest comparison.</p>

      <dialog ref={dialog} className="diary-ask card" onClose={answered} aria-labelledby="diary-ask">
        <p id="diary-ask">
          {asking && ('replace' in asking
            ? 'You already have a photo from today. Replace it with this one?'
            : `Remove ${ofDay(asking.remove)}? This can’t be undone.`)}
        </p>
        <form method="dialog" className="actions">
          <button className="btn btn-slim btn-quiet" value="no">Keep it</button>
          <button className="btn btn-slim" value="yes">{asking && 'replace' in asking ? 'Replace' : 'Remove'}</button>
        </form>
      </dialog>
    </section>
  )
}
