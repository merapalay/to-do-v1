import crypto from 'node:crypto'
import { argon2id, argon2Verify } from 'hash-wasm'

const ARGON2_OPTIONS = Object.freeze({
  parallelism: 1,
  iterations: 3,
  memorySize: 65536,
  hashLength: 32,
})

// A valid Argon2id hash used to keep the password endpoint's timing similar
// when an account does not exist or has no password. Generated for the string
// "not-a-real-password" and never accepted as a real credential.
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$MDEyMzQ1Njc4OWFiY2RlZg$Zsvyzk5goRYDqhgjm1l8QaM8l1b6p7d3/v8dEL0eIvw'

function base64url(value) {
  return Buffer.from(value).toString('base64url')
}

export async function hashPassword(password) {
  return argon2id({
    password: String(password),
    salt: crypto.randomBytes(16),
    ...ARGON2_OPTIONS,
    outputType: 'encoded',
  })
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || stored.length === 0) {
    // Run a real Argon2 verification anyway so callers do not leak whether an
    // account exists through response timing.
    await verifyDummyPassword(password)
    return false
  }

  if (stored.startsWith('$argon2')) {
    try {
      return await argon2Verify({ password: String(password), hash: stored })
    } catch {
      return false
    }
  }

  // Backwards compatibility for the scrypt hashes written by the first
  // version. Successful sign-ins are transparently upgraded to Argon2id.
  if (stored.startsWith('scrypt$')) {
    return verifyLegacyScrypt(password, stored)
  }

  return false
}

export async function verifyDummyPassword(password) {
  try {
    await argon2Verify({ password: String(password), hash: DUMMY_PASSWORD_HASH })
  } catch {
    // The dummy hash is intentionally unusable; timing is the only goal.
  }
  return false
}

export function needsPasswordRehash(stored) {
  return typeof stored === 'string' && stored.startsWith('scrypt$')
}

function verifyLegacyScrypt(password, stored) {
  const [, salt, hash] = stored.split('$')
  if (!salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  if (expected.length === 0) return false
  try {
    const actual = crypto.scryptSync(String(password), salt, expected.length)
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
  } catch {
    return false
  }
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex')
}

export function hashCode(code, challengeId, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${challengeId}:${String(code)}`)
    .digest('hex')
}

export function safeEqual(left, right) {
  const a = Buffer.from(String(left))
  const b = Buffer.from(String(right))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

function sign(encodedHeader, encodedPayload, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url')
}

export function signAccessToken({ userId, sessionId, email }, { authSecret, issuer, audience, accessTokenTtlMs }) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64url(
    JSON.stringify({
      sub: userId,
      sid: sessionId,
      email,
      iss: issuer,
      aud: audience,
      iat: now,
      nbf: now,
      exp: now + Math.floor(accessTokenTtlMs / 1000),
    }),
  )
  return `${header}.${payload}.${sign(header, payload, authSecret)}`
}

export function verifyAccessToken(token, { authSecret, issuer, audience }) {
  if (typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null

  let header
  let payload
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'))
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch {
    return null
  }

  // Pin the algorithm and token type; reject "alg: none" and algorithm swaps.
  if (header?.alg !== 'HS256' || header?.typ !== 'JWT') return null
  if (typeof payload !== 'object' || payload === null) return null

  const expected = Buffer.from(sign(parts[0], parts[1], authSecret), 'base64url')
  let given
  try {
    given = Buffer.from(parts[2], 'base64url')
  } catch {
    return null
  }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null

  const now = Math.floor(Date.now() / 1000)
  if (payload.iss !== issuer || payload.aud !== audience) return null
  if (typeof payload.exp !== 'number' || payload.exp <= now) return null
  if (typeof payload.nbf === 'number' && payload.nbf > now + 30) return null
  if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') return null
  return payload
}
