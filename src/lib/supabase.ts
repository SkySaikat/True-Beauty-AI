import { createClient } from '@supabase/supabase-js'

const env = import.meta.env
// VITE_*: .env.local. NEXT_PUBLIC_*: what Vercel's Supabase integration sets on the live site.
export const url = (env.VITE_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL)?.trim()
export const anonKey = (
  env.VITE_SUPABASE_ANON_KEY ??
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)?.trim()

export const supabase = url && anonKey ? createClient(url, anonKey) : null
