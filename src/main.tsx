import '@fontsource-variable/figtree/wght.css'
import '@fontsource-variable/syne/wght.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './designs.css'
import './motion.css'
import { App } from './App'
import { initTheme } from './lib/theme'

initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
