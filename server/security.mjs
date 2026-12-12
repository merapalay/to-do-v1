import crypto from 'node:crypto'
import { config, isAllowedOrigin } from './config.mjs'

export const ACCESS_COOKIE = 'td_at'
export const REFRESH_COOKIE = 'td_rt'
export const CSRF_COOKIE = 'td_csrf'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function cookieOptions(maxAgeMs, httpOnly = true) {
  return {
    httpOnly,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    path: '/',
    maxAge: maxAgeMs,
  }
}

export function setAuthCookies(res, { accessToken, refreshToken, csrfToken }) {
  if (accessToken) {
    res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(config.accessTokenTtlMs, true))
  }
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions(config.refreshTokenTtlMs, true))
  }
  if (csrfToken) {
    // Readable by the app so it can echo the token back in a header
    // (double-submit CSRF defence). It is not an authentication credential.
    res.cookie(CSRF_COOKIE, csrfToken, cookieOptions(config.refreshTokenTtlMs, false))
  }
}

export function clearAuthCookies(res) {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE]) {
    res.clearCookie(name, {
      httpOnly: name !== CSRF_COOKIE,
      secure: config.cookieSecure,
      sameSite: config.cookieSameSite,
      path: '/',
    })
  }
}

export function readCookie(req, name) {
  const header = req.headers.cookie
  if (!header) return ''
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    if (part.slice(0, index).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(index + 1).trim())
    } catch {
      return ''
    }
  }
  return ''
}

export function hasAuthCookies(req) {
  return Boolean(readCookie(req, ACCESS_COOKIE) || readCookie(req, REFRESH_COOKIE))
}

export function securityHeaders(req, res, next) {
  const connectSources = ["'self'", ...config.appOrigins].join(' ')
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      `connect-src ${connectSources}`,
      "font-src 'self'",
      "manifest-src 'self'",
    ].join('; '),
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site')
  res.setHeader('X-Request-Id', req.id || '')
  if (config.isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload')
  }
  next()
}

export function corsHeaders(req, res, next) {
  const origin = req.headers.origin
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-CSRF-Token, X-Requested-With, Authorization',
    )
    res.setHeader('Access-Control-Max-Age', '86400')
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204)
    return
  }
  next()
}

function sameOrigin(req, origin) {
  try {
    const expected = `${req.protocol}://${req.get('host')}`
    return origin === expected
  } catch {
    return false
  }
}

/**
 * Rejects state-changing browser requests that come from an unapproved
 * origin. This is the primary CSRF gate; the double-submit token below is a
 * second layer for cookie-authenticated requests.
 */
export function originGuard(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    next()
    return
  }

  const origin = req.headers.origin
  if (origin) {
    if (!isAllowedOrigin(origin) && !sameOrigin(req, origin)) {
      res.status(403).json({ error: 'Request origin is not allowed.' })
      return
    }
  } else if (config.isProduction && hasAuthCookies(req)) {
    res.status(403).json({ error: 'Request origin is required.' })
    return
  }

  next()
}

export function csrfGuard(req, res, next) {
  // Refresh is protected by the origin check and is the recovery path when an
  // access token (or the CSRF cookie) has expired, so it must not require the
  // double-submit header.
  if (
    SAFE_METHODS.has(req.method) ||
    !hasAuthCookies(req) ||
    req.path === '/api/auth/refresh'
  ) {
    next()
    return
  }

  const cookieToken = readCookie(req, CSRF_COOKIE)
  const headerToken = String(req.headers['x-csrf-token'] || '')
  const left = Buffer.from(cookieToken)
  const right = Buffer.from(headerToken)
  const valid =
    left.length > 0 &&
    left.length === right.length &&
    crypto.timingSafeEqual(left, right)

  if (!valid) {
    res.status(403).json({ error: 'Your session could not be verified. Please refresh the page.' })
    return
  }
  next()
}

export function requestId(req, res, next) {
  req.id = crypto.randomUUID()
  next()
}

export function apiNoStore(req, res, next) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Pragma', 'no-cache')
  next()
}
