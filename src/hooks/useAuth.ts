import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, authApi } from '../lib/api'
import type { AuthSession, RequestCodeResult, SignInMode } from '../lib/api'
import { navigate } from '../router'

export interface Session {
  email: string
  name: string
  token: string
  hasPassword: boolean
  signedInAt: number
}

const SESSION_KEY = 'to-do.session.v2'
const LEGACY_SESSION_KEY = 'to-do.session'

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false
  const session = value as Record<string, unknown>
  return (
    typeof session.email === 'string' &&
    typeof session.name === 'string' &&
    typeof session.token === 'string' &&
    typeof session.hasPassword === 'boolean' &&
    typeof session.signedInAt === 'number'
  )
}

function loadSession(): Session | null {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY)
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

function toSession(result: AuthSession): Session {
  return {
    email: result.user.email,
    name: result.user.name,
    token: result.token,
    hasPassword: result.user.hasPassword,
    signedInAt: Date.now(),
  }
}

function magicTokenFromUrl(): string | null {
  try {
    const url = new URL(window.location.href)
    return url.searchParams.get('token')
  } catch {
    return null
  }
}

function stripMagicTokenFromUrl() {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('token')) return
    url.searchParams.delete('token')
    const next = `${url.pathname}${url.search}${url.hash}`
    window.history.replaceState(null, '', next)
  } catch {
    // Address bar is not critical; signing in still works.
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(loadSession)
  const [booting, setBooting] = useState(() => magicTokenFromUrl() !== null)
  const [bootError, setBootError] = useState('')
  const exchangeStarted = useRef(false)

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session))
      } else {
        localStorage.removeItem(SESSION_KEY)
      }
    } catch {
      // Storage unavailable: the session still works for this visit.
    }
  }, [session])

  useEffect(() => {
    if (exchangeStarted.current) return
    exchangeStarted.current = true

    const token = magicTokenFromUrl()
    stripMagicTokenFromUrl()
    if (!token) {
      setBooting(false)
      return
    }

    authApi
      .exchangeToken(token)
      .then((result) => {
        setSession(toSession(result))
        setBootError('')
        navigate('dashboard')
      })
      .catch((error) => {
        setBootError(
          `${errorMessage(error)} You can request a fresh link or code below.`,
        )
      })
      .finally(() => setBooting(false))
  }, [])

  useEffect(() => {
    const token = session?.token
    if (!token) return
    let cancelled = false

    authApi
      .me(token)
      .then(({ user }) => {
        if (cancelled) return
        setSession((current) =>
          current && current.token === token
            ? {
                ...current,
                email: user.email,
                name: user.name,
                hasPassword: user.hasPassword,
              }
            : current,
        )
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          setSession((current) => (current?.token === token ? null : current))
        }
      })

    return () => {
      cancelled = true
    }
  }, [session?.token])

  const requestCode = useCallback(
    (email: string, mode: SignInMode): Promise<RequestCodeResult> => authApi.requestCode(email, mode),
    [],
  )

  const verifyCode = useCallback(async (email: string, code: string) => {
    const result = await authApi.verifyCode(email, code)
    setSession(toSession(result))
    setBootError('')
  }, [])

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const result = await authApi.signInWithPassword(email, password)
    setSession(toSession(result))
    setBootError('')
  }, [])

  const setPassword = useCallback(
    async (password: string) => {
      if (!session) throw new ApiError('Please sign in again.', 401)
      await authApi.setPassword(session.token, password)
      setSession((current) => (current ? { ...current, hasPassword: true } : current))
    },
    [session],
  )

  const signOut = useCallback(() => {
    if (session) {
      void authApi.signOut(session.token).catch(() => {
        // Signing out locally is enough if the server is unreachable.
      })
    }
    setSession(null)
  }, [session])

  const clearBootError = useCallback(() => setBootError(''), [])

  return {
    session,
    booting,
    bootError,
    clearBootError,
    requestCode,
    verifyCode,
    signInWithPassword,
    setPassword,
    signOut,
  }
}
