import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

function productionCsp(apiBase: string): Plugin {
  let connectSource = "'self'"
  if (apiBase) {
    try {
      connectSource = `${connectSource} ${new URL(apiBase).origin}`
    } catch {
      // Ignore an invalid build-time URL; relative API calls still work.
    }
  }

  const policy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    `connect-src ${connectSource}`,
    "font-src 'self'",
    "manifest-src 'self'",
  ].join('; ')

  return {
    name: 'to-do-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `  <meta http-equiv="Content-Security-Policy" content="${policy}" />\n  </head>`,
      )
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    // Relative assets let the same build work locally, on GitHub Pages, or on
    // a server that hosts the app at a sub-path. Hash routing needs no rewrites.
    base: './',
    plugins: [react(), productionCsp(env.VITE_API_BASE_URL || '')],
    server: {
      // Local development: run `npm run dev:api` alongside `npm run dev` and
      // the Vite dev server forwards API calls to the Node backend.
      proxy: {
        '/api': {
          target: 'http://localhost:8787',
          changeOrigin: true,
        },
      },
    },
  }
})
