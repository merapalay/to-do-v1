import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'

try {
  // Node 22+ can load a local .env without extra dependencies.
  process.loadEnvFile?.()
} catch {
  // No .env file: rely on real environment variables.
}

import {
  challengeTtlSeconds,
  createChallenge,
  deleteChallenge,
  flushUsers,
  getChallengeByEmail,
  getChallengeById,
  getUser,
  isValidEmail,
  maxAttempts,
  normalizeEmail,
  publicUser,
  rateLimit,
  setPasswordHash,
  upsertUser,
} from './store.mjs'
import { EmailNotConfiguredError, resolveEmailProvider, sendAuthEmail } from './email.mjs'
import {
  hashCode,
  hashPassword,
  safeEqual,
  signSession,
  verifyPassword,
  verifySession,
} from './tokens.mjs'

const PORT = Number(process.env.PORT || 8787)
const IS_PRODUCTION = process.env.NODE_ENV === 'production'

let AUTH_SECRET = process.env.AUTH_SECRET
if (!AUTH_SECRET) {
  if (IS_PRODUCTION) {
    console.error('[auth] AUTH_SECRET is required in production. Set it to a long random string.')
    process.exit(1)
  }
  AUTH_SECRET = crypto.randomBytes(32).toString('hex')
  console.warn('[auth] AUTH_SECRET not set; using a temporary development secret.')
}

const APP_ORIGINS = (process.env.APP_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean)

const PUBLIC_APP_URL = (
  process.env.APP_URL ||
  APP_ORIGINS[0] ||
  `http://localhost:${process.env.VITE_PORT || 5173}`
).replace(/\/$/, '')

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(express.json({ limit: '20kb' }))

if (IS_PRODUCTION && !process.env.APP_URL && APP_ORIGINS.length === 0) {
  console.warn(
    '[server] APP_URL/APP_ORIGIN is not set; magic links will point at localhost. Set it to your public app URL.',
  )
}

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')

  const origin = req.headers.origin
  if (origin && APP_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Max-Age', '86400')
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204)
    return
  }
  next()
})

function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const match = /^Bearer (.+)$/.exec(header)
  const payload = match ? verifySession(match[1], AUTH_SECRET) : null
  if (!payload) {
    res.status(401).json({ error: 'Please sign in again.' })
    return
  }
  const user = getUser(payload.sub)
  if (!user) {
    res.status(401).json({ error: 'Please sign in again.' })
    return
  }
  req.user = user
  req.auth = payload
  next()
}

function sessionResponse(user) {
  return {
    token: signSession(user, AUTH_SECRET),
    user: publicUser(user),
  }
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, emailProvider: resolveEmailProvider() })
})

app.post('/api/auth/request', async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const mode = req.body?.mode === 'code' ? 'code' : 'link'

  if (!isValidEmail(email) || email.length > 254) {
    res.status(400).json({ error: 'Enter a valid email address, like you@example.com.' })
    return
  }

  const withinIpLimit = rateLimit(`request:ip:${req.ip}`, 20, 15 * 60 * 1000)
  const withinEmailLimit = rateLimit(`request:email:${email}`, 5, 15 * 60 * 1000)
  if (!withinIpLimit || !withinEmailLimit) {
    res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' })
    return
  }

  const challenge = createChallenge(email, mode)
  const link = `${PUBLIC_APP_URL}/?token=${encodeURIComponent(challenge.id)}#/login`

  let provider
  try {
    provider = await sendAuthEmail({ to: email, code: challenge.code, link, mode })
  } catch (error) {
    if (error instanceof EmailNotConfiguredError) {
      deleteChallenge(challenge)
      res.status(503).json({ error: "Email delivery isn't configured on this server yet." })
      return
    }
    console.error('[auth] could not send sign-in email:', error.message)
    res.status(502).json({ error: "We couldn't send the email. Please try again in a moment." })
    return
  }

  const body = { ok: true, expiresIn: challengeTtlSeconds() }
  if (provider === 'console' && process.env.DEV_SHOW_CODE === 'true') {
    body.devCode = challenge.code
  }
  res.json(body)
})

app.post('/api/auth/verify', (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const code = String(req.body?.code ?? '').replace(/\s+/g, '')

  const challenge = getChallengeByEmail(email)
  if (!challenge) {
    res.status(400).json({ error: 'That code is no longer valid. Request a new one.' })
    return
  }
  if (challenge.expiresAt <= Date.now()) {
    deleteChallenge(challenge)
    res.status(400).json({ error: 'That code has expired. Request a new one.' })
    return
  }
  if (!/^\d{6}$/.test(code) || !safeEqual(hashCode(code, challenge.id), challenge.codeHash)) {
    challenge.attempts += 1
    if (challenge.attempts >= maxAttempts()) {
      deleteChallenge(challenge)
      res.status(429).json({ error: 'Too many attempts. Request a new code.' })
      return
    }
    res.status(400).json({ error: "That code doesn't match. Check your email and try again." })
    return
  }

  deleteChallenge(challenge)
  const user = upsertUser(email)
  res.json(sessionResponse(user))
})

app.post('/api/auth/session', (req, res) => {
  const id = String(req.body?.token ?? '')
  const challenge = getChallengeById(id)
  if (!challenge) {
    res.status(400).json({ error: 'This sign-in link is invalid or was already used.' })
    return
  }
  if (challenge.expiresAt <= Date.now()) {
    deleteChallenge(challenge)
    res.status(400).json({ error: 'This sign-in link has expired. Request a new one.' })
    return
  }

  deleteChallenge(challenge)
  const user = upsertUser(challenge.email)
  res.json(sessionResponse(user))
})

app.post('/api/auth/password', (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const password = String(req.body?.password ?? '')

  if (!rateLimit(`password:ip:${req.ip}`, 20, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' })
    return
  }
  if (!rateLimit(`password:email:${email}`, 8, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' })
    return
  }

  const user = getUser(email)
  if (!user || !user.passwordHash) {
    res.status(409).json({
      error: 'No password is set for this email. Sign in with a code, then add one from your profile.',
      code: 'no_password',
    })
    return
  }
  if (!verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'That email and password combination is incorrect.' })
    return
  }

  res.json(sessionResponse(user))
})

app.post('/api/auth/password/set', requireAuth, (req, res) => {
  const password = String(req.body?.password ?? '')
  if (password.length < 8 || password.length > 200) {
    res.status(400).json({ error: 'Use a password with at least 8 characters.' })
    return
  }

  setPasswordHash(req.user.email, hashPassword(password))
  res.json({ ok: true })
})

app.get('/api/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) })
})

app.post('/api/auth/signout', (req, res) => {
  res.sendStatus(204)
})

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found.' })
})

/* ------------------------------------------------------------------ */
/* Static frontend                                                    */
/* ------------------------------------------------------------------ */

const distDir = path.join(process.cwd(), 'dist')
const indexFile = path.join(distDir, 'index.html')

if (fs.existsSync(indexFile)) {
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }),
  )
  app.use(express.static(distDir, { index: false, maxAge: 0 }))
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      next()
      return
    }
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(indexFile)
  })
} else {
  app.get('/', (req, res) => {
    res
      .status(503)
      .type('text/plain')
      .send('The frontend has not been built yet. Run "npm run build" first.')
  })
}

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error)
    return
  }
  if (error?.type === 'entity.parse.failed' || error?.status === 400) {
    res.status(400).json({ error: 'Invalid request body.' })
    return
  }
  console.error('[server] unhandled error:', error)
  res.status(500).json({ error: 'Something went wrong. Please try again.' })
})

const server = app.listen(PORT, () => {
  const provider = resolveEmailProvider()
  console.log(`[server] listening on http://localhost:${PORT}`)
  console.log(`[server] app URL: ${PUBLIC_APP_URL}`)
  console.log(`[server] email provider: ${provider ?? 'none (set RESEND_API_KEY or BREVO_API_KEY)'}`)
  if (provider === 'console') {
    console.log('[server] console email mode: codes are printed above, not delivered.')
  }
})

function shutdown(signal) {
  console.log(`[server] ${signal} received, shutting down.`)
  flushUsers()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 3000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
