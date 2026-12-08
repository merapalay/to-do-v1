import crypto from 'node:crypto'

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 days

function base64url(value) {
  return Buffer.from(value).toString('base64url')
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  if (expected.length === 0) return false
  const actual = crypto.scryptSync(password, salt, expected.length)
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
}

export function signSession(user, secret) {
  const now = Math.floor(Date.now() / 1000)
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64url(
    JSON.stringify({
      sub: user.email,
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    }),
  )
  const body = `${header}.${payload}`
  const signature = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${signature}`
}

export function verifySession(token, secret) {
  if (typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null

  const body = `${parts[0]}.${parts[1]}`
  const expected = crypto.createHmac('sha256', secret).update(body).digest()

  let given
  try {
    given = Buffer.from(parts[2], 'base64url')
  } catch {
    return null
  }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null

  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    if (typeof payload?.sub !== 'string') return null
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null
    return payload
  } catch {
    return null
  }
}

export function hashCode(code, challengeId) {
  return crypto.createHash('sha256').update(`${challengeId}:${code}`).digest('hex')
}

export function safeEqual(a, b) {
  const left = Buffer.from(String(a))
  const right = Buffer.from(String(b))
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}
