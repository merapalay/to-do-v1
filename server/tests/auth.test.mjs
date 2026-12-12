import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { once } from 'node:events'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-v1-test-'))
process.env.NODE_ENV = 'test'
process.env.DATA_DIR = dataDir
process.env.AUTH_SECRET = 'test-secret-'.repeat(6)
process.env.EMAIL_PROVIDER = 'console'
process.env.DEV_SHOW_CODE = 'true'
process.env.DISABLE_HIBP = 'true'
process.env.APP_ORIGIN = 'http://localhost:5173'
process.env.APP_URL = 'http://localhost:5173'
process.env.REFRESH_GRACE_SECONDS = '0.2'
process.env.COOKIE_SECURE = 'false'
process.env.COOKIE_SAMESITE = 'lax'

const { createApp } = await import('../app.mjs')
const { flushUsers, getChallengeByEmail } = await import('../store.mjs')
const { flushSessions } = await import('../sessions.mjs')

const ALLOWED_ORIGIN = 'http://localhost:5173'
let server
let base

before(async () => {
  const app = createApp()
  server = app.listen(0)
  await once(server, 'listening')
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  flushSessions()
  await new Promise((resolve) => server.close(resolve))
  fs.rmSync(dataDir, { recursive: true, force: true })
})

function jar() {
  const map = new Map()
  return {
    absorb(response) {
      for (const line of response.headers.getSetCookie?.() ?? []) {
        const pair = line.split(';')[0]
        const index = pair.indexOf('=')
        if (index === -1) continue
        const name = pair.slice(0, index).trim()
        const value = pair.slice(index + 1).trim()
        if (value === '' || /max-age=0/i.test(line)) map.delete(name)
        else map.set(name, value)
      }
    },
    header() {
      return [...map.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
    },
    get(name) {
      return map.get(name) ?? ''
    },
    set(name, value) {
      map.set(name, value)
    },
  }
}

async function call(store, pathname, options = {}) {
  const method = options.method ?? 'GET'
  const headers = {
    Origin: options.origin ?? ALLOWED_ORIGIN,
    ...(options.headers ?? {}),
  }
  if (store.header()) headers.Cookie = store.header()
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET' && options.csrf !== false) {
    const token = store.get('td_csrf')
    if (token) headers['X-CSRF-Token'] = token
  }
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  store.absorb(response)
  return response
}

async function requestCode(store, email, mode = 'code') {
  const response = await call(store, '/api/auth/request', {
    method: 'POST',
    body: { email, mode },
  })
  assert.equal(response.status, 200)
  const payload = await response.json()
  return payload
}

async function signInWithCode(email) {
  const store = jar()
  const payload = await requestCode(store, email, 'code')
  assert.match(payload.devCode, /^\d{6}$/)
  const response = await call(store, '/api/auth/verify', {
    method: 'POST',
    body: { email, code: payload.devCode },
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.ok(body.csrfToken, 'auth response should include the CSRF token')
  return { store, user: body.user, csrfToken: body.csrfToken }
}

test('health is public and does not leak provider details', async () => {
  const response = await fetch(`${base}/api/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
})

test('OTP sign-in sets HttpOnly cookies and never returns a bearer token', async () => {
  const { store, user, csrfToken } = await signInWithCode('cookie@example.com')
  assert.equal(user.email, 'cookie@example.com')
  assert.ok(store.get('td_at'))
  assert.ok(store.get('td_rt'))
  assert.equal(store.get('td_csrf'), csrfToken)

  const setCookies = store.header()
  assert.match(setCookies, /td_at=/)
  const me = await call(store, '/api/me')
  assert.equal(me.status, 200)
  const payload = await me.json()
  assert.equal(payload.user.email, 'cookie@example.com')
  assert.equal(payload.token, undefined)
})

test('short-lived access token can be renewed with the refresh cookie', async () => {
  const { store } = await signInWithCode('refresh@example.com')
  const before = store.get('td_rt')
  const response = await call(store, '/api/auth/refresh', { method: 'POST' })
  assert.equal(response.status, 200)
  assert.notEqual(store.get('td_rt'), before)
})

test('refresh token reuse revokes the session family', async () => {
  const { store } = await signInWithCode('reuse@example.com')
  const oldRefresh = store.get('td_rt')
  const rotated = await call(store, '/api/auth/refresh', { method: 'POST' })
  assert.equal(rotated.status, 200)

  await new Promise((resolve) => setTimeout(resolve, 350))
  const replayJar = jar()
  replayJar.set('td_rt', oldRefresh)
  const replay = await call(replayJar, '/api/auth/refresh', { method: 'POST' })
  assert.equal(replay.status, 401)

  const current = await call(store, '/api/auth/refresh', { method: 'POST' })
  assert.equal(current.status, 401)
})

test('password is stored as Argon2id and signs in with the same generic errors', async () => {
  const { store, user } = await signInWithCode('argon@example.com')
  assert.equal(user.hasPassword, false)

  const setResponse = await call(store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'a very long passphrase for testing' },
  })
  assert.equal(setResponse.status, 200)

  flushUsers()
  const usersFile = JSON.parse(fs.readFileSync(path.join(dataDir, 'users.json'), 'utf8'))
  const stored = usersFile.users['argon@example.com'].passwordHash
  assert.match(stored, /^\$argon2id\$/)
  assert.ok(!stored.includes('a very long passphrase'))

  const wrong = await call(jar(), '/api/auth/password', {
    method: 'POST',
    body: { email: 'argon@example.com', password: 'wrong-password' },
  })
  const unknown = await call(jar(), '/api/auth/password', {
    method: 'POST',
    body: { email: 'nobody@example.com', password: 'wrong-password' },
  })
  assert.equal(wrong.status, 401)
  assert.equal(unknown.status, 401)
  assert.equal((await wrong.json()).error, (await unknown.json()).error)
})

test('changing a password requires the current one and signs out other sessions', async () => {
  const first = await signInWithCode('change@example.com')
  await call(first.store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'the first long password' },
  })

  const second = await signInWithCode('change@example.com')
  const withoutCurrent = await call(second.store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'the second long password' },
  })
  assert.equal(withoutCurrent.status, 403)

  const withCurrent = await call(second.store, '/api/auth/password/set', {
    method: 'POST',
    body: {
      password: 'the second long password',
      currentPassword: 'the first long password',
    },
  })
  assert.equal(withCurrent.status, 200)

  const oldSession = await call(first.store, '/api/me')
  assert.equal(oldSession.status, 401)
})

test('CSRF header is required for cookie-authenticated writes', async () => {
  const { store } = await signInWithCode('csrf@example.com')
  const blocked = await call(store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'a sufficiently long password' },
    csrf: false,
  })
  assert.equal(blocked.status, 403)

  const allowed = await call(store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'a sufficiently long password' },
  })
  assert.equal(allowed.status, 200)
})

test('untrusted origins are rejected and CORS is not wildcard', async () => {
  const { store } = await signInWithCode('origin@example.com')
  const evil = await call(store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'a sufficiently long password' },
    origin: 'https://evil.example',
  })
  assert.equal(evil.status, 403)

  const preflight = await fetch(`${base}/api/me`, {
    method: 'OPTIONS',
    headers: {
      Origin: ALLOWED_ORIGIN,
      'Access-Control-Request-Method': 'GET',
    },
  })
  assert.equal(preflight.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN)
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')

  const evilPreflight = await fetch(`${base}/api/me`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://evil.example',
      'Access-Control-Request-Method': 'GET',
    },
  })
  assert.equal(evilPreflight.headers.get('access-control-allow-origin'), null)
})

test('security headers are present and API responses are not cached', async () => {
  const response = await fetch(`${base}/api/health`)
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/)
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('x-powered-by'), null)
})

test('magic link is single-use', async () => {
  const email = 'magic@example.com'
  const store = jar()
  await requestCode(store, email, 'link')
  const challenge = getChallengeByEmail(email)
  assert.ok(challenge?.id)

  const first = await call(store, '/api/auth/session', {
    method: 'POST',
    body: { token: challenge.id },
  })
  assert.equal(first.status, 200)

  const second = await call(jar(), '/api/auth/session', {
    method: 'POST',
    body: { token: challenge.id },
  })
  assert.equal(second.status, 400)
})

test('OTP attempts are limited', async () => {
  const email = 'attempts@example.com'
  const store = jar()
  await requestCode(store, email, 'code')

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await call(store, '/api/auth/verify', {
      method: 'POST',
      body: { email, code: '000000' },
    })
    assert.ok([400, 429].includes(response.status))
  }

  const afterLockout = await call(store, '/api/auth/verify', {
    method: 'POST',
    body: { email, code: '000000' },
  })
  assert.equal(afterLockout.status, 400)
})

test('request rate limits return 429 with Retry-After', async () => {
  const email = 'ratelimit@example.com'
  const store = jar()
  for (let index = 0; index < 5; index += 1) {
    await requestCode(store, email, 'code')
  }
  const limited = await call(store, '/api/auth/request', {
    method: 'POST',
    body: { email, mode: 'code' },
  })
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get('retry-after')) > 0)
})

test('unknown fields and malformed payloads are rejected', async () => {
  const store = jar()
  const extraField = await call(store, '/api/auth/request', {
    method: 'POST',
    body: { email: 'extra@example.com', mode: 'code', isAdmin: true },
  })
  assert.equal(extraField.status, 400)

  const badEmail = await call(store, '/api/auth/request', {
    method: 'POST',
    body: { email: 'not-an-email', mode: 'code' },
  })
  assert.equal(badEmail.status, 400)

  const wrongType = await call(store, '/api/auth/request', {
    method: 'POST',
    body: { email: 42, mode: 'code' },
  })
  assert.equal(wrongType.status, 400)
})

test('account export and deletion require authentication and re-check the password', async () => {
  const { store } = await signInWithCode('delete@example.com')
  await call(store, '/api/auth/password/set', {
    method: 'POST',
    body: { password: 'a password to delete with' },
  })

  const exported = await call(store, '/api/account/export', { method: 'POST' })
  assert.equal(exported.status, 200)
  const exportBody = await exported.json()
  assert.equal(exportBody.account.email, 'delete@example.com')
  assert.equal(exportBody.account.passwordHash, undefined)

  const wrong = await call(store, '/api/account/delete', {
    method: 'POST',
    body: { confirm: 'DELETE', password: 'wrong' },
  })
  assert.equal(wrong.status, 403)

  const deleted = await call(store, '/api/account/delete', {
    method: 'POST',
    body: { confirm: 'DELETE', password: 'a password to delete with' },
  })
  assert.equal(deleted.status, 204)

  const me = await call(store, '/api/me')
  assert.equal(me.status, 401)
})

test('signed-out refresh cookies cannot be reused', async () => {
  const { store } = await signInWithCode('signout@example.com')
  const refresh = store.get('td_rt')
  const out = await call(store, '/api/auth/signout', { method: 'POST' })
  assert.equal(out.status, 204)

  const replayJar = jar()
  replayJar.set('td_rt', refresh)
  const replay = await call(replayJar, '/api/auth/refresh', { method: 'POST' })
  assert.equal(replay.status, 401)
})
