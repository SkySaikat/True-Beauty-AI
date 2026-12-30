import type { Session } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { ensureSession } from '../src/lib/session'

type Client = Parameters<typeof ensureSession>[0]

const session = (id: string) => ({ access_token: id }) as Session

function fakeClient(opts: { existing?: Session; signInError?: string; readError?: string }) {
  let signIns = 0
  const client = {
    auth: {
      getSession: async () => ({
        data: { session: opts.existing ?? null },
        error: opts.readError ? { message: opts.readError } : null,
      }),
      signInAnonymously: async () => {
        signIns++
        return opts.signInError
          ? { data: { session: null, user: null }, error: { message: opts.signInError } }
          : { data: { session: session('new'), user: null }, error: null }
      },
    },
  } as unknown as Client
  return { client, signIns: () => signIns }
}

describe('ensureSession', () => {
  it('returns the existing session without signing in', async () => {
    const existing = session('old')
    const fake = fakeClient({ existing })
    await expect(ensureSession(fake.client)).resolves.toBe(existing)
    expect(fake.signIns()).toBe(0)
  })

  it('signs in anonymously when there is no session', async () => {
    const fake = fakeClient({})
    await expect(ensureSession(fake.client)).resolves.toEqual(session('new'))
    expect(fake.signIns()).toBe(1)
  })

  it('throws the sign-in error message', async () => {
    const fake = fakeClient({ signInError: 'Anonymous sign-ins are disabled' })
    await expect(ensureSession(fake.client)).rejects.toThrow('Anonymous sign-ins are disabled')
  })

  it('does not create a second guest when the saved session cannot be read', async () => {
    const fake = fakeClient({ readError: 'Failed to fetch' })
    await expect(ensureSession(fake.client)).rejects.toThrow('Failed to fetch')
    expect(fake.signIns()).toBe(0)
  })
})
