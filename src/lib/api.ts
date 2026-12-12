export interface AuthUser {
  id: string
  email: string
  name: string
  hasPassword: boolean
  createdAt: number
}

export interface AuthResult {
  user: AuthUser
  csrfToken?: string
}

export interface RequestCodeResult {
  ok: boolean
  expiresIn: number
  devCode?: string
}

export interface SessionInfo {
  id: string
  createdAt: number
  lastUsedAt: number
  current: boolean
  ip: string
  userAgent: string
}

export type SignInMode = 'link' | 'code'

export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const PUBLIC_AUTH_PATHS = new Set([
  '/api/auth/request',
  '/api/auth/verify',
  '/api/auth/session',
  '/api/auth/password',
  '/api/auth/refresh',
  '/api/auth/signout',
])

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Internal: prevents an infinite refresh loop. */
  canRefresh?: boolean
}

function readCookie(name: string): string {
  try {
    for (const part of document.cookie.split(';')) {
      const index = part.indexOf('=')
      if (index === -1) continue
      if (part.slice(0, index).trim() === name) {
        return decodeURIComponent(part.slice(index + 1).trim())
      }
    }
  } catch {
    // Cookies may be unavailable; the request will fail with a clear error.
  }
  return ''
}

// A separately hosted frontend cannot read the API domain's cookie, so the
// server also returns the CSRF token in auth responses. Keep it in memory
// (never localStorage) and fall back to the cookie for same-origin hosting.
let csrfToken = ''

function currentCsrfToken(): string {
  return csrfToken || readCookie('td_csrf')
}

function rememberCsrfToken(data: unknown) {
  if (data && typeof data === 'object' && typeof (data as { csrfToken?: unknown }).csrfToken === 'string') {
    csrfToken = (data as { csrfToken: string }).csrfToken
  }
}

async function rawRequest(path: string, options: RequestOptions = {}): Promise<Response> {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const token = currentCsrfToken()
    if (token) headers['X-CSRF-Token'] = token
  }

  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(
      "We couldn't reach the sign-in server. Check your connection and try again.",
      0,
    )
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    const payload = data as { error?: unknown; code?: unknown } | null
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : 'Something went wrong. Please try again in a moment.'
    const code = typeof payload?.code === 'string' ? payload.code : undefined
    throw new ApiError(message, response.status, code)
  }
  rememberCsrfToken(data)
  return data as T
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const canRefresh = options.canRefresh !== false && !PUBLIC_AUTH_PATHS.has(path)
  let response = await rawRequest(path, options)

  if (response.status === 401 && canRefresh) {
    // Access tokens are short-lived. Try one silent rotation, then replay the
    // original request with the fresh cookies.
    const refreshResponse = await rawRequest('/api/auth/refresh', { method: 'POST' })
    if (refreshResponse.ok) {
      response = await rawRequest(path, options)
    }
  }

  return parseResponse<T>(response)
}

export const authApi = {
  requestCode(email: string, mode: SignInMode) {
    return request<RequestCodeResult>('/api/auth/request', {
      method: 'POST',
      body: { email, mode },
    })
  },

  verifyCode(email: string, code: string) {
    return request<AuthResult>('/api/auth/verify', {
      method: 'POST',
      body: { email, code },
    })
  },

  exchangeToken(token: string) {
    return request<AuthResult>('/api/auth/session', {
      method: 'POST',
      body: { token },
    })
  },

  signInWithPassword(email: string, password: string) {
    return request<AuthResult>('/api/auth/password', {
      method: 'POST',
      body: { email, password },
    })
  },

  me() {
    return request<AuthResult>('/api/me')
  },

  async refresh() {
    const response = await rawRequest('/api/auth/refresh', { method: 'POST' })
    return parseResponse<AuthResult>(response)
  },

  setPassword(password: string, currentPassword?: string) {
    return request<{ ok: boolean }>('/api/auth/password/set', {
      method: 'POST',
      body: currentPassword === undefined ? { password } : { password, currentPassword },
    })
  },

  signOut() {
    return request<void>('/api/auth/signout', {
      method: 'POST',
      canRefresh: false,
    })
  },

  listSessions() {
    return request<{ sessions: SessionInfo[] }>('/api/sessions')
  },

  revokeOtherSessions() {
    return request<{ ok: boolean; revoked: number }>('/api/sessions/revoke-others', {
      method: 'POST',
    })
  },

  revokeSession(id: string) {
    return request<void>(`/api/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  async exportAccount(): Promise<Blob> {
    const response = await rawRequest('/api/account/export', { method: 'POST' })
    if (!response.ok) {
      await parseResponse<unknown>(response)
    }
    return response.blob()
  },

  deleteAccount(password?: string) {
    return request<void>('/api/account/delete', {
      method: 'POST',
      body: password === undefined ? { confirm: 'DELETE' } : { confirm: 'DELETE', password },
    })
  },
}
