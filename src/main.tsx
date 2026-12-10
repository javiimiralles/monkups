import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import '@fontsource-variable/hanken-grotesk/wght.css'
import '@fontsource-variable/hanken-grotesk/wght-italic.css'
// Additional text overlay fonts are locally bundled and loaded on demand; see FONTS in src/domain/overlays.ts and src/services/fontLoader.ts.
import './styles.css'

// Lets Claude Code edit the design over MCP while the dev server runs; builds leave it (and zod) out.
if (import.meta.env.DEV) void import('./mcp/bridge')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
