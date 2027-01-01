// The request handling both functions share. Never log a body: photos, prompts, questions and answers stay private.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { isBlocked, isUsedUp, takeSlot, today, type Parsed, type Route } from './shared.ts'

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
}

const reply = (status: number, body: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

type Model<T> = {
  kind: 'image' | 'message'
  cap: number
  parse: (body: unknown) => Parsed<T>
  /** Tried in order; a route whose secrets are not all set is skipped. */
  routes: Route<T>[]
  /** Seconds to wait for one route before trying the next. */
  patience: number
  /** The key of the answer in our response. */
  field: 'image' | 'text'
  refusal: string
}

export function serve<T>(model: Model<T>) {
  const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
  const db = createClient(Deno.env.get('SUPABASE_URL')!, secrets.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  async function handle(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    if (request.method !== 'POST') return reply(405, { message: 'Use POST.' })

    const token = request.headers.get('authorization')?.replace(/^Bearer /i, '')
    const user = token ? (await db.auth.getUser(token)).data.user : null
    if (!user) return reply(401, { message: 'Please reload the page and try again.' })

    const routes = model.routes.flatMap((route) => {
      const secrets = route.keys.map((key) => Deno.env.get(key)?.trim() ?? '') // a pasted value often ends in a space or a line break
      return secrets.every(Boolean) ? [{ ...route, secrets }] : []
    })
    if (!routes.length) return reply(503, { message: 'Not connected yet.' })

    if (Number(request.headers.get('content-length')) > 5_000_000) return reply(400, { message: 'That is too large to send.' })
    const input = model.parse(await request.json().catch(() => null))
    if (!input.ok) return reply(400, { message: input.message })

    const row = { user_id: user.id, period_start: today(), kind: model.kind }
    const used = await takeSlot(
      model.cap,
      async () => {
        const { data, error } = await db.from('ai_usage').select('count').match(row).maybeSingle()
        if (error) throw error
        return data ? (data.count as number) : null
      },
      async (from, to) => {
        const { data, error } =
          from === null
            ? await db.from('ai_usage').insert({ ...row, count: to }).select()
            : await db.from('ai_usage').update({ count: to }).match({ ...row, count: from }).select()
        // 23505: another request created the row first
        if (error && error.code !== '23505') throw error
        return Boolean(data?.length)
      },
    )
    if (used === null) return reply(429, { message: 'That’s the limit for today. Try again tomorrow.' })

    // A call that fails past here still counts, so failures cannot be retried without limit.
    let refused = false
    let usedUp = false // a free daily allowance ran out
    const failed: number[] = [] // the status of every route that did not answer; 0 when it never replied
    for (const route of routes) {
      const call = route.call(input.value, route.secrets)
      if (!call) continue
      const response = await fetch(call.url, {
        method: 'POST',
        headers: call.headers,
        body: call.body,
        signal: AbortSignal.timeout((route.patience ?? model.patience) * 1000),
      }).catch(() => null)
      const json: unknown = await response?.json().catch(() => null)
      // which key and model answered, never what was asked
      const answer = response?.ok ? route.pick(json) : undefined
      // which key and model answered and whether an answer was in it, never what was asked
      console.log(model.kind, route.keys[0], route.model, response?.status ?? 'timeout', answer ? 'answered' : 'nothing', used)
      if (answer) return reply(200, { [model.field]: answer })
      // Google's filter sometimes refuses an ordinary beauty question, so a refusal also moves to the next route.
      // A reply that could not be read is a failure, not a refusal.
      refused = (Boolean(response?.ok) && json !== null) || isBlocked(json)
      usedUp ||= isUsedUp(json)
      failed.push(response?.status ?? 0)
    }
    if (refused) return reply(422, { message: model.refusal })
    // 402: Google's prepaid credit has run out. Only said when nothing else was wrong, since a retry cannot help.
    if (failed.length && failed.every((status) => status === 402))
      return reply(502, { message: 'This is paused: the AI account that does it is out of credit. Everything else still works.' })
    // the app shows 429 as "the limit for today", which is what this is
    if (usedUp) return reply(429, { message: 'Today’s free pictures are used up. Try again tomorrow.' })
    // Never pass Google's 429 or 503 through: the app reads those as "your daily limit" and "not set up".
    return reply(502, { message: 'The model is busy or unavailable. Try again in a moment.' })
  }

  Deno.serve((request) =>
    handle(request).catch(() => {
      console.log(model.kind, 500)
      return reply(500, { message: 'That didn’t work. Try again in a moment.' })
    }),
  )
}
