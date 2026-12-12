import crypto from 'node:crypto'
import { config } from './config.mjs'
import { createJsonStore } from './persist.mjs'
import { hashCode } from './tokens.mjs'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const userStore = createJsonStore({
  fileName: 'users.json',
  fallback: () => ({ users: {} }),
})

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function isValidEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value)
}

export function nameFromEmail(email) {
  const local = email.split('@')[0] || 'Friend'
  const cleaned = local.replace(/[._-]+/g, ' ').trim()
  if (!cleaned) return 'Friend'
  return cleaned.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function users() {
  const data = userStore.get()
  if (!data.users || typeof data.users !== 'object') data.users = {}

  // Migrate records written before user ids existed.
  let changed = false
  for (const user of Object.values(data.users)) {
    if (user && typeof user === 'object' && typeof user.id !== 'string') {
      user.id = crypto.randomUUID()
      changed = true
    }
  }
  if (changed) userStore.save()
  return data.users
}

export function getUser(email) {
  return users()[email] ?? null
}

export function getUserById(id) {
  if (typeof id !== 'string') return null
  for (const user of Object.values(users())) {
    if (user?.id === id) return user
  }
  return null
}

export function upsertUser(email) {
  const all = users()
  const existing = all[email]
  if (existing) return existing

  const user = {
    id: crypto.randomUUID(),
    email,
    name: nameFromEmail(email),
    passwordHash: null,
    createdAt: Date.now(),
  }
  all[email] = user
  userStore.save()
  return user
}

export function setPasswordHash(email, passwordHash) {
  const all = users()
  const user = all[email] ?? upsertUser(email)
  user.passwordHash = passwordHash
  user.passwordUpdatedAt = Date.now()
  userStore.save()
  return user
}

export function deleteUser(id) {
  const all = users()
  for (const [email, user] of Object.entries(all)) {
    if (user?.id === id) {
      delete all[email]
      userStore.save()
      return true
    }
  }
  return false
}

export function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  }
}

export function flushUsers() {
  userStore.flush()
}

/* ------------------------------------------------------------------ */
/* One-time sign-in challenges                                        */
/* ------------------------------------------------------------------ */

const challenges = new Map()
const challengeByEmail = new Map()

export function createChallenge(email, mode) {
  const id = crypto.randomBytes(32).toString('base64url')
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  const challenge = {
    id,
    email,
    mode,
    code,
    codeHash: hashCode(code, id, config.authSecret),
    attempts: 0,
    createdAt: Date.now(),
    expiresAt: Date.now() + config.challengeTtlMs,
  }

  const previousId = challengeByEmail.get(email)
  if (previousId) challenges.delete(previousId)

  challenges.set(id, challenge)
  challengeByEmail.set(email, id)
  return challenge
}

export function challengeTtlSeconds() {
  return config.challengeTtlMs / 1000
}

export function maxAttempts() {
  return config.maxCodeAttempts
}

export function getChallengeByEmail(email) {
  const id = challengeByEmail.get(email)
  return id ? (challenges.get(id) ?? null) : null
}

export function getChallengeById(id) {
  return challenges.get(id) ?? null
}

export function deleteChallenge(challenge) {
  if (!challenge) return
  challenges.delete(challenge.id)
  if (challengeByEmail.get(challenge.email) === challenge.id) {
    challengeByEmail.delete(challenge.email)
  }
}

export function deleteChallengesForEmail(email) {
  const challenge = getChallengeByEmail(email)
  if (challenge) deleteChallenge(challenge)
}

export function challengeCount() {
  return challenges.size
}

/* ------------------------------------------------------------------ */
/* In-memory rate limiting (single instance)                          */
/* ------------------------------------------------------------------ */

const buckets = new Map()
const MAX_BUCKETS = 10_000

export function rateLimit(key, max, windowMs) {
  const now = Date.now()
  const hits = (buckets.get(key) ?? []).filter((time) => now - time < windowMs)

  if (hits.length >= max) {
    buckets.set(key, hits)
    const retryAfterMs = Math.max(1000, windowMs - (now - hits[0]))
    return { ok: false, retryAfterMs }
  }

  hits.push(now)
  buckets.set(key, hits)

  // Bound memory even when an attacker rotates keys.
  if (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next().value
    if (oldest !== undefined) buckets.delete(oldest)
  }

  return { ok: true, retryAfterMs: 0 }
}

export function resetRateLimit(key) {
  buckets.delete(key)
}

const cleanup = setInterval(() => {
  const now = Date.now()
  for (const challenge of challenges.values()) {
    if (challenge.expiresAt <= now) deleteChallenge(challenge)
  }
  for (const [key, hits] of buckets) {
    const fresh = hits.filter((time) => now - time < 15 * 60 * 1000)
    if (fresh.length === 0) buckets.delete(key)
    else buckets.set(key, fresh)
  }
}, 60 * 1000)
cleanup.unref?.()
