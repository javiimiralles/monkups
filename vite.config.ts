import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { monkupsMcp } from './src/mcp/vitePlugin.ts'

/**
 * The design chat keeps the user's Anthropic key in the page, so builds lock down where scripts run and where
 * data may go: an injected script cannot run, and cannot send the key anywhere but these hosts.
 * Build only: the dev server needs inline scripts (React refresh) and its HMR websocket.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com https://plus.unsplash.com",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com https://opencode.ai https://openrouter.ai https://api.unsplash.com https://images.unsplash.com https://plus.unsplash.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const contentSecurityPolicy = (): Plugin => ({
  name: 'monkups-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
})

const MPA_ROUTES: Record<string, string> = {
  '/app': '/app/index.html',
  '/app/': '/app/index.html',
  '/about': '/about/index.html',
  '/about/': '/about/index.html',
  '/privacy': '/privacy/index.html',
  '/privacy/': '/privacy/index.html',
}

const mpaRoutes = (): Plugin => {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url) {
      const [pathname, query] = req.url.split('?')
      const target = MPA_ROUTES[pathname]
      if (target) req.url = query ? `${target}?${query}` : target
    }
    next()
  }
  return {
    name: 'monkups-mpa-routes',
    configureServer(server) {
      server.middlewares.use(rewrite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
    },
  }
}

export default defineConfig({
  appType: 'mpa',
  plugins: [react(), monkupsMcp(), mpaRoutes(), contentSecurityPolicy()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        app: 'app/index.html',
        about: 'about/index.html',
        privacy: 'privacy/index.html',
      },
    },
  },
})
