import { createApp, flushData, resolveEmailProvider } from './app.mjs'
import { config } from './config.mjs'
import { flushSessions } from './sessions.mjs'

const app = createApp()

const server = app.listen(config.port, () => {
  console.log(`[server] listening on http://localhost:${config.port}`)
  console.log(`[server] app URL: ${config.publicAppUrl}`)
  console.log(`[server] email provider: ${resolveEmailProvider() ?? 'none'}`)
  console.log(`[server] cookies: SameSite=${config.cookieSameSite} Secure=${config.cookieSecure}`)
  if (resolveEmailProvider() === 'console') {
    console.log('[server] console email mode: codes are printed to this log, not delivered.')
  }
})

function shutdown(signal) {
  console.log(`[server] ${signal} received, shutting down.`)
  flushData()
  flushSessions()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 3000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
