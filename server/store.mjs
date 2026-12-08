import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { hashCode } from './tokens.mjs'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CHALLENGE_TTL_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function isValidEmail(value) {
  return EMAIL_PATTERN.test(value)
}

export function nameFromEmail(email) {
  const local = email.split('@')[0] || 'Friend'
  const cleaned = local.replace(/[._-]+/g, ' ').trim()
  if (!cleaned) return 'Friend'
  return cleaned.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

/* ------------------------------------------------------------------ */
/* Users are persisted to a small JSON file so passwords survive      */
/* restarts. OTP challenges stay in memory and expire after ten       */
/* minutes, which is enough for a single-instance deployment.         */
/* ------------------------------------------------------------------ */

let users = null
let saveTimer = null

function dataDir() {
  return process.env.DATA_DIR || path.join(process.cwd(), 'data')
}

function usersFile() {
  return path.join(dataDir(), 'users.json')
}

function loadUsers() {
  if (users) return users
  try {
    const parsed = JSON.parse(fs.readFileSync(usersFile(), 'utf8'))
    users = parsed && typeof parsed.users === 'object' && parsed.users !== null ? parsed.users : {}
  } catch {
    users = {}
  }
  return users
}

export function flushUsers() {
  if (!users) return
  if (saveTimer !== null) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  const payload = JSON.stringify({ version: 1, users }, null, 2)
  const target = usersFile()
  const temp = `${target}.${process.pid}.tmp`
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(temp, payload, 'utf8')
    fs.renameSync(temp, target)
  } catch (error) {
    console.error('[store] could not save users file:', error.message)
    try {
      fs.rmSync(temp, { force: true })
    } catch {
      /* ignore */
    }
  }
}

function scheduleSave() {
  if (saveTimer !== null) clearTimeout(saveTimer)
  saveTimer = setTimeout(flushUsers, 250)
  saveTimer.unref?.()
}

export function getUser(email) {
  return loadUsers()[email] ?? null
}

export function upsertUser(email) {
  const all = loadUsers()
  const existing = all[email]
  if (existing) return existing

  const user = {
    email,
    name: nameFromEmail(email),
    passwordHash: null,
    createdAt: Date.now(),
  }
  all[email] = user
  scheduleSave()
  return user
}

export function setPasswordHash(email, passwordHash) {
  const all = loadUsers()
  const user = all[email] ?? upsertUser(email)
  user.passwordHash = passwordHash
  scheduleSave()
  return user
}

export function publicUser(user) {
  return {
    email: user.email,
    name: user.name,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  }
}

/* ------------------------------------------------------------------ */
/* One-time sign-in challenges                                        */
/* ------------------------------------------------------------------ */

const challenges = new Map()
const challengeByEmail = new Map()

export function createChallenge(email, mode) {
  const id = crypto.randomBytes(24).toString('base64url')
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
  const challenge = {
    id,
    email,
    mode,
    code,
    codeHash: hashCode(code, id),
    attempts: 0,
    createdAt: Date.now(),
    expiresAt: Date.now() + CHALLENGE_TTL_MS,
  }

  const previousId = challengeByEmail.get(email)
  if (previousId) challenges.delete(previousId)

  challenges.set(id, challenge)
  challengeByEmail.set(email, id)
  return challenge
}

export function challengeTtlSeconds() {
  return CHALLENGE_TTL_MS / 1000
}

export function maxAttempts() {
  return MAX_ATTEMPTS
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

/* ------------------------------------------------------------------ */
/* Simple in-memory rate limiting                                     */
/* ------------------------------------------------------------------ */

const buckets = new Map()

export function rateLimit(key, max, windowMs) {
  const now = Date.now()
  const hits = (buckets.get(key) ?? []).filter((time) => now - time < windowMs)
  if (hits.length >= max) {
    buckets.set(key, hits)
    return false
  }
  hits.push(now)
  buckets.set(key, hits)
  return true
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
