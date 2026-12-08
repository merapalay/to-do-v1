export interface AuthUser {
  email: string
  name: string
  hasPassword: boolean
  createdAt: number
}

export interface AuthSession {
  token: string
  user: AuthUser
}

export interface RequestCodeResult {
  ok: boolean
  expiresIn: number
  devCode?: string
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

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  token?: string
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(
      "We couldn't reach the sign-in server. Check your connection and try again.",
      0,
    )
  }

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

  return data as T
}

export const authApi = {
  requestCode(email: string, mode: SignInMode) {
    return request<RequestCodeResult>('/api/auth/request', {
      method: 'POST',
      body: { email, mode },
    })
  },

  verifyCode(email: string, code: string) {
    return request<AuthSession>('/api/auth/verify', {
      method: 'POST',
      body: { email, code },
    })
  },

  exchangeToken(token: string) {
    return request<AuthSession>('/api/auth/session', {
      method: 'POST',
      body: { token },
    })
  },

  signInWithPassword(email: string, password: string) {
    return request<AuthSession>('/api/auth/password', {
      method: 'POST',
      body: { email, password },
    })
  },

  me(token: string) {
    return request<{ user: AuthUser }>('/api/me', { token })
  },

  setPassword(token: string, password: string) {
    return request<{ ok: boolean }>('/api/auth/password/set', {
      method: 'POST',
      body: { password },
      token,
    })
  },

  signOut(token: string) {
    return request<void>('/api/auth/signout', { method: 'POST', token })
  },
}
