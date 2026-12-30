import { ensureSession } from './session'
import { supabase } from './supabase'

/** A call to a paid model on the server. 'not-connected' means the server side is not set up yet. */
export type AiResult<T> = { kind: 'ok'; value: T } | { kind: 'not-connected' } | { kind: 'error'; message: string }

async function call<T>(name: string, body: unknown, pick: (json: Record<string, unknown>) => T | undefined): Promise<AiResult<T>> {
  if (!supabase) return { kind: 'not-connected' }
  try {
    const session = await ensureSession(supabase)
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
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

/** Asks the image model to draw `prompt` on the person's own photo. The photo leaves the device for this. */
export const renderLook = (photo: string, prompt: string) => call('look', { photo, prompt }, text('image'))

/** Asks the language model a free question, with what is known about the person as context. */
export const askModel = (question: string, context: string) => call('chat', { question, context }, text('text'))
