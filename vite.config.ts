import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [tailwindcss()],
  // Vercel's Supabase integration names its public settings NEXT_PUBLIC_SUPABASE_*
  envPrefix: ['VITE_', 'NEXT_PUBLIC_SUPABASE_'],
  // prototype/ has its own throwaway node script
  test: { include: ['tests/**/*.test.ts'] },
})
