import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import { config } from './config.mjs'
import { audit } from './audit.mjs'
import { EmailNotConfiguredError, resolveEmailProvider, sendAuthEmail } from './email.mjs'
import { isBreachedPassword } from './passwords.mjs'
import {
  ACCESS_COOKIE,
  clearAuthCookies,
  csrfGuard,
  corsHeaders,
  originGuard,
  readCookie,
  REFRESH_COOKIE,
  requestId,
  securityHeaders,
  setAuthCookies,
  apiNoStore,
} from './security.mjs'
import {
  createSession,
  getSessionById,
  listSessions,
  markSessionReauthenticated,
  revokeAllSessions,
  revokeOtherSessions,
  revokeSession,
  revokeSessionByRefreshToken,
  rotateSession,
} from './sessions.mjs'
import {
  challengeTtlSeconds,
  createChallenge,
  deleteChallenge,
  deleteChallengesForEmail,
  deleteUser,
  flushUsers,
  getChallengeByEmail,
  getChallengeById,
  getUser,
  getUserById,
  maxAttempts,
  normalizeEmail,
  publicUser,
  rateLimit,
  setPasswordHash,
  upsertUser,
} from './store.mjs'
import {
  hashCode,
  hashPassword,
  needsPasswordRehash,
  safeEqual,
  verifyAccessToken,
  verifyPassword,
} from './tokens.mjs'
import {
  deleteAccountSchema,
  magicTokenSchema,
  parseBody,
  passwordSignInSchema,
  requestCodeSchema,
  setPasswordSchema,
  verifyCodeSchema,
} from './validation.mjs'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const REAUTH_WINDOW_MS = 10 * 60 * 1000

function limit(req, res, key, max, windowMs) {
  const result = rateLimit(key, max, windowMs)
  if (result.ok) return false
  res.setHeader('Retry-After', String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))))
  res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' })
  return true
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use(requestId)
  app.use(securityHeaders)
  app.use(corsHeaders)
  app.use(originGuard)

  app.use('/api', apiNoStore)
  app.use(express.json({ limit: '16kb', strict: true }))

  app.use((req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next()
      return
    }
    const length = Number(req.headers['content-length'] || 0)
    if (length > 0 && !req.is('application/json')) {
      res.status(415).json({ error: 'Send JSON with a Content-Type of application/json.' })
      return
    }
    next()
  })

  app.use(csrfGuard)

  function requireAuth(req, res, next) {
    const token = readCookie(req, ACCESS_COOKIE)
    const payload = verifyAccessToken(token, config)
    if (!payload) {
      res.status(401).json({ error: 'Please sign in again.' })
      return
    }

    const session = getSessionById(payload.sid)
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= Date.now() ||
      session.userId !== payload.sub
    ) {
      res.status(401).json({ error: 'Please sign in again.' })
      return
    }

    const user = getUserById(payload.sub)
    if (!user) {
      res.status(401).json({ error: 'Please sign in again.' })
      return
    }

    req.user = user
    req.session = session
    req.auth = payload
    next()
  }

  function startSession(req, res, user, event) {
    const tokens = createSession(user, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    })
    setAuthCookies(res, tokens)
    audit(event, req, { email: user.email, userId: user.id, sessionId: tokens.session.id })
    // The CSRF token is also returned in the body so a separately hosted
    // frontend (which cannot read the API domain's cookie) can send it back.
    res.json({ user: publicUser(user), csrfToken: tokens.csrfToken })
  }

  app.get('/api/health', (req, res) => {
    res.json({ ok: true })
  })

  /* ------------------------------ Magic link / OTP ------------------------------ */

  app.post('/api/auth/request', async (req, res) => {
    const parsed = parseBody(requestCodeSchema, req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error })
      return
    }

    const { email, mode = 'link' } = parsed.data
    if (limit(req, res, `request:ip:${req.ip}`, 20, 15 * 60 * 1000)) return
    if (limit(req, res, `request:email:${email}`, 5, 15 * 60 * 1000)) return

    const challenge = createChallenge(email, mode)
    const link = `${config.publicAppUrl}/?token=${encodeURIComponent(challenge.id)}#/login`

    let provider
    try {
      provider = await sendAuthEmail({ to: email, code: challenge.code, link, mode })
    } catch (error) {
      deleteChallenge(challenge)
      if (error instanceof EmailNotConfiguredError) {
        res.status(503).json({ error: "Email delivery isn't configured on this server yet." })
        return
      }
      console.error('[auth] could not send sign-in email:', error.message)
      audit('auth.email_failed', req, { email })
      res.status(502).json({ error: "We couldn't send the email. Please try again in a moment." })
      return
    }

    audit('auth.code_requested', req, { email, mode, provider })
    const body = { ok: true, expiresIn: challengeTtlSeconds() }
    if (provider === 'console' && config.devShowCode) body.devCode = challenge.code
    res.json(body)
  })

  app.post('/api/auth/verify', (req, res) => {
    const parsed = parseBody(verifyCodeSchema, req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error })
      return
    }
    if (limit(req, res, `verify:ip:${req.ip}`, 40, 15 * 60 * 1000)) return

    const { email, code } = parsed.data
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

    const matches = safeEqual(hashCode(code, challenge.id, config.authSecret), challenge.codeHash)
    if (!matches) {
      challenge.attempts += 1
      audit('auth.code_failed', req, { email })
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
    startSession(req, res, user, 'auth.code_verified')
  })

  app.post('/api/auth/session', (req, res) => {
    const parsed = parseBody(magicTokenSchema, req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: 'This sign-in link is invalid or was already used.' })
      return
    }
    if (limit(req, res, `magic:ip:${req.ip}`, 40, 15 * 60 * 1000)) return

    const challenge = getChallengeById(parsed.data.token)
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
    startSession(req, res, user, 'auth.magic_link_verified')
  })

  /* --------------------------------- Password ---------------------------------- */

  app.post('/api/auth/password', async (req, res) => {
    const parsed = parseBody(passwordSignInSchema, req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error })
      return
    }
    const { email, password } = parsed.data
    if (limit(req, res, `password:ip:${req.ip}`, 20, 15 * 60 * 1000)) return
    if (limit(req, res, `password:email:${email}`, 8, 15 * 60 * 1000)) return

    const user = getUser(email)
    const valid = await verifyPassword(password, user?.passwordHash)

    if (!user || !valid) {
      audit('auth.password_failed', req, { email })
      // The same response for unknown accounts, accounts without a password,
      // and wrong passwords prevents account enumeration.
      res.status(401).json({ error: 'That email and password combination is incorrect.' })
      return
    }

    if (needsPasswordRehash(user.passwordHash)) {
      setPasswordHash(email, await hashPassword(password))
    }

    startSession(req, res, user, 'auth.password_verified')
  })

  app.post('/api/auth/password/set', requireAuth, async (req, res) => {
    const parsed = parseBody(setPasswordSchema, req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error })
      return
    }
    if (limit(req, res, `password-set:ip:${req.ip}`, 10, 15 * 60 * 1000)) return

    const { password, currentPassword } = parsed.data
    if (req.user.passwordHash) {
      if (!currentPassword || !(await verifyPassword(currentPassword, req.user.passwordHash))) {
        audit('auth.password_change_failed', req, { email: req.user.email, userId: req.user.id })
        res.status(403).json({ error: 'Enter your current password to set a new one.' })
        return
      }
    }

    if (await isBreachedPassword(password)) {
      res
        .status(400)
        .json({ error: 'Choose a password that has not appeared in a known data breach.' })
      return
    }

    setPasswordHash(req.user.email, await hashPassword(password))
    revokeOtherSessions(req.user.id, req.session.id)
    markSessionReauthenticated(req.session.id)
    audit('auth.password_changed', req, { email: req.user.email, userId: req.user.id })
    res.json({ ok: true })
  })

  /* --------------------------------- Sessions ---------------------------------- */

  app.post('/api/auth/refresh', (req, res) => {
    if (limit(req, res, `refresh:ip:${req.ip}`, 120, 15 * 60 * 1000)) return

    const result = rotateSession(readCookie(req, REFRESH_COOKIE), {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    })
    if (!result) {
      clearAuthCookies(res)
      res.status(401).json({ error: 'Please sign in again.' })
      return
    }
    if (result.reused) {
      clearAuthCookies(res)
      audit('auth.refresh_reuse', req, { email: result.session?.email })
      res.status(401).json({ error: 'Please sign in again.' })
      return
    }

    const user = getUserById(result.session.userId)
    if (!user) {
      revokeSession(result.session.id, 'user_missing')
      clearAuthCookies(res)
      res.status(401).json({ error: 'Please sign in again.' })
      return
    }

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      csrfToken: result.csrfToken,
    })
    res.json({ user: publicUser(user), csrfToken: result.csrfToken })
  })

  app.post('/api/auth/signout', (req, res) => {
    const accessToken = readCookie(req, ACCESS_COOKIE)
    const payload = verifyAccessToken(accessToken, config)
    if (payload) revokeSession(payload.sid, 'signout')
    const refreshToken = readCookie(req, REFRESH_COOKIE)
    if (refreshToken) revokeSessionByRefreshToken(refreshToken, 'signout')
    clearAuthCookies(res)
    audit('auth.signout', req, { userId: payload?.sub })
    res.sendStatus(204)
  })

  app.get('/api/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) })
  })

  app.get('/api/sessions', requireAuth, (req, res) => {
    res.json({ sessions: listSessions(req.user.id, req.session.id) })
  })

  app.post('/api/sessions/revoke-others', requireAuth, (req, res) => {
    const revoked = revokeOtherSessions(req.user.id, req.session.id, 'user_revoked')
    audit('auth.sessions_revoked', req, { userId: req.user.id, revoked })
    res.json({ ok: true, revoked })
  })

  app.delete('/api/sessions/:id', requireAuth, (req, res) => {
    const target = getSessionById(req.params.id)
    if (!target || target.userId !== req.user.id) {
      res.status(404).json({ error: 'Session not found.' })
      return
    }
    revokeSession(target.id, 'user_revoked')
    audit('auth.session_revoked', req, { userId: req.user.id, sessionId: target.id })
    res.sendStatus(204)
  })

  /* --------------------------- Account data controls --------------------------- */

  app.post('/api/account/export', requireAuth, (req, res) => {
    if (limit(req, res, `export:user:${req.user.id}`, 3, 24 * 60 * 60 * 1000)) return

    const payload = {
      exportedAt: new Date().toISOString(),
      account: publicUser(req.user),
      sessions: listSessions(req.user.id, req.session.id),
    }
    audit('account.exported', req, { userId: req.user.id, email: req.user.email })
    res.setHeader('Content-Disposition', 'attachment; filename="to-do-v1-account.json"')
    res.json(payload)
  })

  app.post('/api/account/delete', requireAuth, async (req, res) => {
    const parsed = parseBody(deleteAccountSchema, req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error })
      return
    }

    const { password } = parsed.data
    if (req.user.passwordHash) {
      if (!password || !(await verifyPassword(password, req.user.passwordHash))) {
        res.status(403).json({ error: 'Enter your password to delete this account.' })
        return
      }
    } else if (Date.now() - req.session.authAt > REAUTH_WINDOW_MS) {
      res.status(403).json({ error: 'Sign in again before deleting your account.' })
      return
    }

    const { email, id } = req.user
    revokeAllSessions(id, 'account_deleted')
    deleteUser(id)
    deleteChallengesForEmail(email)
    clearAuthCookies(res)
    audit('account.deleted', req, { email, userId: id })
    res.sendStatus(204)
  })

  /* ---------------------------------- Errors ----------------------------------- */

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found.' })
  })

  /* ------------------------------- Static app ---------------------------------- */

  const distDir = path.join(process.cwd(), 'dist')
  const indexFile = path.join(distDir, 'index.html')

  if (fs.existsSync(indexFile)) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }),
    )
    // `express.static` ignores dotfiles by default, so mount `.well-known`
    // explicitly to serve security.txt.
    app.use(
      '/.well-known',
      express.static(path.join(distDir, '.well-known'), {
        dotfiles: 'allow',
        maxAge: '1h',
      }),
    )
    app.use(express.static(distDir, { index: false, maxAge: 0 }))
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) {
        next()
        return
      }
      // Only return the SPA shell for navigation requests, not for missing
      // assets or files.
      if (!String(req.headers.accept || '').includes('text/html')) {
        res.status(404).type('text/plain').send('Not found.')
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
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid request body.' })
      return
    }
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request body is too large.' })
      return
    }
    console.error(`[server] unhandled error (${req.id || 'no-request-id'}):`, error.message)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })

  return app
}

export function flushData() {
  flushUsers()
}

export { resolveEmailProvider }
