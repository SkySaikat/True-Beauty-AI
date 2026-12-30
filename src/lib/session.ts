import type { Session, SupabaseClient } from '@supabase/supabase-js'

type AuthClient = { auth: Pick<SupabaseClient['auth'], 'getSession' | 'signInAnonymously'> }

export async function ensureSession(client: AuthClient): Promise<Session> {
  const existing = await client.auth.getSession()
  if (existing.data.session) return existing.data.session
  // a failed read is not "no session": signing in here would replace the guest who owns the saved data
  if (existing.error) throw new Error(`Could not sign you in: ${existing.error.message}`)

  const { data, error } = await client.auth.signInAnonymously()
  if (error) throw new Error(`Could not sign you in: ${error.message}`)
  if (!data.session) throw new Error('Could not sign you in. Please try again.')
  return data.session
}
