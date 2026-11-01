import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './lib/pptx-engine'
import { applyResolvedTheme, readStoredTheme, resolveTheme } from './lib/theme'
import App from './App'
import './styles.css'

applyResolvedTheme(resolveTheme(readStoredTheme()))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
