import { ensureSession } from './session'
import { anonKey, supabase, url } from './supabase'

/** A call to a paid model on the server. 'not-connected' means the server side is not set up yet. */
export type AiResult<T> = { kind: 'ok'; value: T } | { kind: 'not-connected' } | { kind: 'error'; message: string }

async function call<T>(name: string, body: unknown, pick: (json: Record<string, unknown>) => T | undefined): Promise<AiResult<T>> {
  if (!supabase) return { kind: 'not-connected' }
  try {
    const session = await ensureSession(supabase)
    const response = await fetch(`${url}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${session.access_token}`,
        apikey: anonKey ?? '',
      },
      body: JSON.stringify(body),
    }).catch(() => null)
    // a function that is not deployed fails its preflight, which the browser reports as a network failure
    if (!response) return { kind: 'not-connected' }
    // 404: the function is not deployed. 503: it is, but has no model key yet.
    if (response.status === 404 || response.status === 503) return { kind: 'not-connected' }
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>
    const value = response.ok ? pick(json) : undefined
    if (value !== undefined) return { kind: 'ok', value }
    if (response.status === 429) return { kind: 'error', message: 'That’s the limit for today. Try again tomorrow.' }
    return { kind: 'error', message: typeof json.message === 'string' ? json.message : 'That didn’t work. Try again in a moment.' }
  } catch (error) {
    return { kind: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' }
  }
}

const text = (key: string) => (json: Record<string, unknown>) => (typeof json[key] === 'string' ? (json[key] as string) : undefined)

/** A JPEG copy of the photo with its long side at most `side`. */
async function shrink(photo: string, side: number) {
  const image = new Image()
  image.src = photo
  await image.decode()
  const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * scale)
  canvas.height = Math.round(image.naturalHeight * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.92)
}

const SMALL_SIDE = 510 // the same number as SMALL_SIDE in supabase/functions/_shared/shared.ts, which refuses anything larger

/** Asks the image model to draw `prompt` on the person's own photo. The photo leaves the device for this.
    A small copy goes with it, for the service that takes nothing bigger. */
export const renderLook = async (photo: string, prompt: string) =>
  call('look', { photo, small: await shrink(photo, SMALL_SIDE).catch(() => undefined), prompt }, text('image'))

/** Asks the language model a free question, with what is known about the person as context. */
export const askModel = (question: string, context: string) => call('chat', { question, context }, text('text'))
