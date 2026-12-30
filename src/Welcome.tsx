import { useRef, useState } from 'react'
import { ensureSession } from './lib/session'
import { supabase } from './lib/supabase'
import { SampleNest } from './SampleNest'

export function Welcome() {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  // a ref, not state: a second tap must be refused before React re-renders, or it creates a second guest
  const inFlight = useRef(false)

  async function takeSelfie() {
    if (inFlight.current) return
    if (!supabase) {
      setStatus('Not connected yet. Add your Supabase keys to .env.local.')
      return
    }
    inFlight.current = true
    setBusy(true)
    setStatus('')
    try {
      await ensureSession(supabase)
      setStatus("You're in as a guest. The camera is the next build step.")
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Sign-in failed. Please try again.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <main className="flex h-dvh flex-col overflow-y-auto px-6 pt-[max(24px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <p className="display text-brand tracking-[-.02em]">True Beauty</p>
      <div className="nest-box mt-4 mb-5 grid min-h-40 flex-1 place-items-center">
        <SampleNest />
      </div>
      <div className="mb-[22px] grid gap-3">
        <h1 className="display text-title-xl">See what suits your face.</h1>
        <p className="text-muted">
          A selfie and five questions. Your colours, haircuts and glow tips, worked out on your phone. Free.
        </p>
      </div>
      <button
        type="button"
        className="min-h-[58px] w-full shrink-0 rounded-button bg-ink text-button font-bold text-stage transition-transform active:scale-[.98] aria-disabled:opacity-60"
        aria-disabled={busy}
        onClick={takeSelfie}
      >
        Take my selfie
      </button>
      <p role="status" className="min-h-12 pt-2 text-center text-small text-muted">
        {status}
      </p>
    </main>
  )
}
