import crypto from 'node:crypto'
import path from 'node:path'

try {
  // Node 22+ can load a local .env without extra dependencies. This must run
  // before any environment value below is read.
  process.loadEnvFile?.()
} catch {
  // No .env file: rely on real environment variables.
}

const IS_PRODUCTION = process.env.NODE_ENV === 'production'

function parseOrigins(value) {
  return String(value || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
    .filter((origin) => /^https?:\/\/[^/]+$/i.test(origin))
}

let authSecret = process.env.AUTH_SECRET || ''
if (!authSecret) {
  if (IS_PRODUCTION) {
    console.error('[config] AUTH_SECRET is required in production.')
    process.exit(1)
  }
  authSecret = crypto.randomBytes(32).toString('hex')
  console.warn('[config] AUTH_SECRET not set; using a temporary development secret.')
}
if (IS_PRODUCTION && authSecret.length < 32) {
  console.error('[config] AUTH_SECRET must be at least 32 characters in production.')
  process.exit(1)
}

const appOrigins = parseOrigins(process.env.APP_ORIGIN)
const sameSiteCandidate = String(process.env.COOKIE_SAMESITE || '').toLowerCase()
// Default to Lax, which is the safe choice when the app and API share an
// origin (the recommended deployment). A separately hosted frontend must set
// COOKIE_SAMESITE=none and understand browser third-party-cookie limits.
const cookieSameSite = ['lax', 'strict', 'none'].includes(sameSiteCandidate)
  ? sameSiteCandidate
  : 'lax'

const cookieSecure =
  process.env.COOKIE_SECURE === 'true' || (IS_PRODUCTION && process.env.COOKIE_SECURE !== 'false')

function minutes(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export const config = Object.freeze({
  isProduction: IS_PRODUCTION,
  port: Number(process.env.PORT || 8787),
  authSecret,
  issuer: 'to-do-v1',
  audience: 'to-do-v1-web',
  appOrigins,
  publicAppUrl: (
    process.env.APP_URL ||
    appOrigins[0] ||
    `http://localhost:${process.env.VITE_PORT || 5173}`
  ).replace(/\/$/, ''),
  dataDir: process.env.DATA_DIR || path.join(process.cwd(), 'data'),
  cookieSecure,
  cookieSameSite,
  accessTokenTtlMs: minutes(process.env.ACCESS_TOKEN_TTL_MINUTES, 10) * 60 * 1000,
  refreshTokenTtlMs: minutes(process.env.REFRESH_TOKEN_TTL_DAYS, 30) * 24 * 60 * 60 * 1000,
  refreshGraceMs: minutes(process.env.REFRESH_GRACE_SECONDS, 1) * 1000,
  challengeTtlMs: 10 * 60 * 1000,
  maxCodeAttempts: 5,
  hibpEnabled: process.env.DISABLE_HIBP !== 'true',
  devShowCode: !IS_PRODUCTION && process.env.DEV_SHOW_CODE === 'true',
  allowConsoleEmail:
    !IS_PRODUCTION || process.env.ALLOW_CONSOLE_EMAIL === 'true',
})

export function isAllowedOrigin(origin) {
  if (!origin) return false
  return config.appOrigins.includes(origin.replace(/\/$/, ''))
}

if (config.isProduction && config.appOrigins.length === 0) {
  console.warn(
    '[config] APP_ORIGIN is not set; cross-origin browser requests will be rejected.',
  )
}
