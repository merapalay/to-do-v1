import { useCallback, useEffect, useState } from 'react'

export interface Session {
  email: string
  signedInAt: number
}

const SESSION_KEY = 'to-do.session'

function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false
  const session = value as Record<string, unknown>
  return typeof session.email === 'string' && typeof session.signedInAt === 'number'
}

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isSession(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(loadSession)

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

  const signIn = useCallback((email: string) => {
    setSession({ email: email.trim().toLowerCase(), signedInAt: Date.now() })
  }, [])

  const signOut = useCallback(() => {
    setSession(null)
  }, [])

  return { session, signIn, signOut }
}
