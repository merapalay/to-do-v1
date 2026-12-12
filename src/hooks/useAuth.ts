import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, authApi } from '../lib/api'
import type { AuthResult, RequestCodeResult, SignInMode } from '../lib/api'
import { navigate } from '../router'

export interface Session {
  id: string
  email: string
  name: string
  hasPassword: boolean
  createdAt: number
  signedInAt: number
}

const LEGACY_SESSION_KEYS = ['to-do.session', 'to-do.session.v2']

function toSession(result: AuthResult): Session {
  return {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    hasPassword: result.user.hasPassword,
    createdAt: result.user.createdAt,
    signedInAt: Date.now(),
  }
}

function magicTokenFromUrl(): string | null {
  try {
    return new URL(window.location.href).searchParams.get('token')
  } catch {
    return null
  }
}

function stripMagicTokenFromUrl() {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('token')) return
    url.searchParams.delete('token')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  } catch {
    // The address bar is not critical; signing in still works.
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [booting, setBooting] = useState(true)
  const [bootError, setBootError] = useState('')
  const bootStarted = useRef(false)

  useEffect(() => {
    try {
      for (const key of LEGACY_SESSION_KEYS) localStorage.removeItem(key)
    } catch {
      // Storage may be unavailable; no session is written there anymore.
    }
  }, [])

  useEffect(() => {
    if (bootStarted.current) return
    bootStarted.current = true

    const token = magicTokenFromUrl()
    stripMagicTokenFromUrl()

    const done = (result: AuthResult | null) => {
      if (result) {
        setSession(toSession(result))
        setBootError('')
      }
      setBooting(false)
    }

    if (token) {
      authApi
        .exchangeToken(token)
        .then((result) => {
          done(result)
          navigate('dashboard')
        })
        .catch((error) => {
          setBootError(`${errorMessage(error)} You can request a fresh link or code below.`)
          setBooting(false)
        })
      return
    }

    authApi
      .refresh()
      .then(done)
      .catch((error) => {
        if (error instanceof ApiError && error.status === 401) {
          done(null)
          return
        }
        setBootError(errorMessage(error))
        setBooting(false)
      })
  }, [])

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

  const setPassword = useCallback(async (password: string, currentPassword?: string) => {
    await authApi.setPassword(password, currentPassword)
    setSession((current) => (current ? { ...current, hasPassword: true } : current))
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.signOut()
    } catch {
      // Signing out locally is the fallback if the server is unreachable.
    }
    setSession(null)
  }, [])

  const deleteAccount = useCallback(async (password?: string) => {
    await authApi.deleteAccount(password)
    setSession(null)
  }, [])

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
    deleteAccount,
  }
}
