import crypto from 'node:crypto'
import { config } from './config.mjs'
import { createJsonStore } from './persist.mjs'
import {
  hashToken,
  randomToken,
  signAccessToken,
} from './tokens.mjs'

const sessionStore = createJsonStore({
  fileName: 'sessions.json',
  fallback: () => ({ sessions: {} }),
})

function sessions() {
  const data = sessionStore.get()
  if (!data.sessions || typeof data.sessions !== 'object') data.sessions = {}
  return data.sessions
}

function newRefreshToken() {
  return randomToken(48)
}

function sanitizeIp(ip) {
  return typeof ip === 'string' ? ip.slice(0, 64) : ''
}

function sanitizeAgent(agent) {
  return typeof agent === 'string' ? agent.slice(0, 240) : ''
}

function accessFor(session) {
  return signAccessToken(
    { userId: session.userId, sessionId: session.id, email: session.email },
    config,
  )
}

function publicSession(session) {
  return {
    id: session.id,
    createdAt: session.createdAt,
    lastUsedAt: session.lastUsedAt,
    current: false,
    ip: session.ip || '',
    userAgent: session.userAgent || '',
  }
}

export function createSession(user, meta = {}) {
  const now = Date.now()
  const refreshToken = newRefreshToken()
  const session = {
    id: crypto.randomUUID(),
    userId: user.id,
    email: user.email,
    tokenHash: hashToken(refreshToken),
    previousTokenHash: null,
    previousRotatedAt: 0,
    csrfToken: randomToken(24),
    createdAt: now,
    lastUsedAt: now,
    authAt: now,
    expiresAt: now + config.refreshTokenTtlMs,
    revokedAt: null,
    ip: sanitizeIp(meta.ip),
    userAgent: sanitizeAgent(meta.userAgent),
  }

  sessionStore.mutate((data) => {
    data.sessions[session.id] = session
  })

  return {
    session,
    accessToken: accessFor(session),
    refreshToken,
    csrfToken: session.csrfToken,
  }
}

function findByRefreshToken(refreshToken) {
  if (typeof refreshToken !== 'string' || refreshToken.length < 32) return null
  const digest = hashToken(refreshToken)
  const all = sessions()
  for (const session of Object.values(all)) {
    if (session?.tokenHash === digest) {
      return { session, matched: 'current' }
    }
  }
  for (const session of Object.values(all)) {
    if (session?.previousTokenHash === digest) {
      return { session, matched: 'previous' }
    }
  }
  return null
}

/**
 * Rotates a refresh token. If a rotated token is replayed after the small
 * grace window (parallel tabs), the whole session is revoked as a theft
 * signal. Returns null when the token is missing, expired, or revoked.
 */
export function rotateSession(refreshToken, meta = {}) {
  const found = findByRefreshToken(refreshToken)
  if (!found) return null

  const { session, matched } = found
  const now = Date.now()
  if (session.revokedAt || session.expiresAt <= now) return null

  if (matched === 'previous') {
    if (now - session.previousRotatedAt > config.refreshGraceMs) {
      revokeSession(session.id, 'refresh_token_reuse')
      return { reused: true }
    }
    session.lastUsedAt = now
    sessionStore.save()
    return {
      session,
      accessToken: accessFor(session),
      refreshToken: null,
      csrfToken: session.csrfToken,
      reused: false,
    }
  }

  const nextRefreshToken = newRefreshToken()
  session.previousTokenHash = session.tokenHash
  session.previousRotatedAt = now
  session.tokenHash = hashToken(nextRefreshToken)
  session.lastUsedAt = now
  session.ip = sanitizeIp(meta.ip) || session.ip
  session.userAgent = sanitizeAgent(meta.userAgent) || session.userAgent
  sessionStore.save()

  return {
    session,
    accessToken: accessFor(session),
    refreshToken: nextRefreshToken,
    csrfToken: session.csrfToken,
    reused: false,
  }
}

export function getSessionById(id) {
  return sessions()[id] ?? null
}

export function revokeSession(id, reason = 'signout') {
  const session = sessions()[id]
  if (!session || session.revokedAt) return false
  session.revokedAt = Date.now()
  session.revokedReason = reason
  sessionStore.save()
  return true
}

export function revokeSessionByRefreshToken(refreshToken, reason = 'signout') {
  const found = findByRefreshToken(refreshToken)
  if (!found) return null
  revokeSession(found.session.id, reason)
  return found.session
}

export function revokeOtherSessions(userId, keepSessionId, reason = 'password_change') {
  const now = Date.now()
  let revoked = 0
  for (const session of Object.values(sessions())) {
    if (session.userId !== userId || session.id === keepSessionId || session.revokedAt) continue
    session.revokedAt = now
    session.revokedReason = reason
    revoked += 1
  }
  if (revoked > 0) sessionStore.save()
  return revoked
}

export function revokeAllSessions(userId, reason = 'account_deleted') {
  const now = Date.now()
  let revoked = 0
  for (const session of Object.values(sessions())) {
    if (session.userId !== userId || session.revokedAt) continue
    session.revokedAt = now
    session.revokedReason = reason
    revoked += 1
  }
  if (revoked > 0) sessionStore.save()
  return revoked
}

export function listSessions(userId, currentSessionId) {
  return Object.values(sessions())
    .filter((session) => session.userId === userId && !session.revokedAt && session.expiresAt > Date.now())
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .map((session) => ({
      ...publicSession(session),
      current: session.id === currentSessionId,
    }))
}

export function markSessionReauthenticated(sessionId) {
  const session = sessions()[sessionId]
  if (!session) return
  session.authAt = Date.now()
  sessionStore.save()
}

export function flushSessions() {
  sessionStore.flush()
}

export function purgeExpiredSessions() {
  const now = Date.now()
  let removed = 0
  sessionStore.mutate((data) => {
    for (const [id, session] of Object.entries(data.sessions)) {
      if (session.expiresAt <= now || (session.revokedAt && now - session.revokedAt > 7 * 24 * 60 * 60 * 1000)) {
        delete data.sessions[id]
        removed += 1
      }
    }
  })
  return removed
}

const cleanup = setInterval(purgeExpiredSessions, 60 * 60 * 1000)
cleanup.unref?.()
