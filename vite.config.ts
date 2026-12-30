import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [tailwindcss()],
  // prototype/ has its own throwaway node script
  test: { include: ['tests/**/*.test.ts'] },
})
