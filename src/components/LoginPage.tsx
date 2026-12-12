import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { RequestCodeResult, SignInMode } from '../lib/api'

type Stage = 'email' | 'sent' | 'password'

interface LoginPageProps {
  bootError: string
  onRequestCode: (email: string, mode: SignInMode) => Promise<RequestCodeResult>
  onVerifyCode: (email: string, code: string) => Promise<void>
  onPasswordSignIn: (email: string, password: string) => Promise<void>
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

function messageFor(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Something went wrong. Please try again in a moment.'
}

export function LoginPage({
  bootError,
  onRequestCode,
  onVerifyCode,
  onPasswordSignIn,
}: LoginPageProps) {
  const [mode, setMode] = useState<SignInMode>('link')
  const [stage, setStage] = useState<Stage>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState<RequestCodeResult | null>(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [passwordSubmitting, setPasswordSubmitting] = useState(false)

  const emailRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const sentHeadingRef = useRef<HTMLHeadingElement>(null)

  const visibleError = error || (stage === 'email' ? bootError : '')
  const minutes = sent ? Math.max(1, Math.round(sent.expiresIn / 60)) : 10

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (stage === 'sent') {
        if (mode === 'code') codeRef.current?.focus()
        else sentHeadingRef.current?.focus()
      } else if (stage === 'password') {
        passwordRef.current?.focus()
      }
    }, 60)
    return () => window.clearTimeout(timer)
  }, [stage, mode])

  async function deliver(nextMode: SignInMode) {
    const trimmed = email.trim().toLowerCase()
    if (!isValidEmail(trimmed)) {
      setError('Enter a valid email address, like you@example.com.')
      setFeedback('')
      return
    }

    setSending(true)
    setError('')
    setFeedback(nextMode === 'link' ? 'Sending your magic link…' : 'Sending your sign-in code…')

    try {
      const result = await onRequestCode(trimmed, nextMode)
      setMode(nextMode)
      setCode('')
      setSent(result)
      setStage('sent')
      setFeedback(
        nextMode === 'link'
          ? `Magic link sent to ${trimmed}.`
          : `We sent a 6-digit code to ${trimmed}.`,
      )
    } catch (requestError) {
      setFeedback('')
      setError(messageFor(requestError))
    } finally {
      setSending(false)
    }
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void deliver(mode)
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (code.length !== 6) {
      setError('Enter all six digits of the code.')
      return
    }

    setVerifying(true)
    setError('')
    try {
      await onVerifyCode(email.trim().toLowerCase(), code)
    } catch (verifyError) {
      setError(messageFor(verifyError))
    } finally {
      setVerifying(false)
    }
  }

  async function handlePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isValidEmail(email)) {
      setError('Enter a valid email address first.')
      return
    }
    if (password.length < 1) {
      setError('Enter your password.')
      return
    }

    setPasswordSubmitting(true)
    setError('')
    try {
      await onPasswordSignIn(email.trim().toLowerCase(), password)
    } catch (passwordError) {
      setError(messageFor(passwordError))
    } finally {
      setPasswordSubmitting(false)
    }
  }

  function backToEmail() {
    setStage('email')
    setError('')
    setFeedback('')
    setCode('')
    setPassword('')
    setSent(null)
  }

  function switchMode(nextMode: SignInMode) {
    setMode(nextMode)
    setError('')
    setFeedback('')
  }

  const methodLabel = mode === 'link' ? 'magic link' : 'code'

  return (
    <div className="auth">
      <div className="auth__card">
        <div className="auth__brand">
          <span className="auth__logo" aria-hidden="true">
            ✓
          </span>
          <span className="auth__brand-name">
            TO_DO<span className="auth__version">_v1</span>
          </span>
        </div>

        {stage === 'email' && (
          <>
            <h1 className="auth__title">Welcome back</h1>
            <p className="auth__subtitle">
              Sign in to see your dashboard, personal tasks, and shared groups.
            </p>

            <div className="auth__modes" role="group" aria-label="Sign-in method">
              <button
                type="button"
                className="auth__mode"
                aria-pressed={mode === 'link'}
                onClick={() => switchMode('link')}
                disabled={sending}
              >
                <span aria-hidden="true">✉️</span> Magic link
              </button>
              <button
                type="button"
                className="auth__mode"
                aria-pressed={mode === 'code'}
                onClick={() => switchMode('code')}
                disabled={sending}
              >
                <span aria-hidden="true">🔢</span> Email code
              </button>
            </div>

            <form className="auth__form" onSubmit={handleSend} noValidate>
              <div className="auth__field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
                  ref={emailRef}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  autoFocus
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (error) setError('')
                  }}
                  aria-invalid={visibleError ? true : undefined}
                  aria-describedby={visibleError ? 'auth-error' : 'auth-email-hint'}
                />
                <p id="auth-email-hint" className="auth__hint">
                  We&apos;ll email you a {methodLabel} — no password needed.
                </p>
              </div>

              {visibleError && (
                <p id="auth-error" className="auth__error auth__error--block" role="alert">
                  {visibleError}
                </p>
              )}

              <button type="submit" className="auth__submit" disabled={sending}>
                {sending
                  ? 'Sending…'
                  : mode === 'link'
                    ? 'Send magic link'
                    : 'Send sign-in code'}
              </button>

              <p className="auth__status" role="status" aria-live="polite">
                {feedback}
              </p>
            </form>

            <div className="auth__divider" aria-hidden="true">
              <span>or</span>
            </div>

            <button
              type="button"
              className="auth__link-button"
              onClick={() => {
                setStage('password')
                setError('')
                setFeedback('')
              }}
            >
              Use a password instead
            </button>
          </>
        )}

        {stage === 'sent' && (
          <>
            <div className="auth__sent-icon" aria-hidden="true">
              {mode === 'link' ? '📬' : '🔐'}
            </div>
            <h1 className="auth__title" tabIndex={-1} ref={sentHeadingRef}>
              {mode === 'link' ? 'Check your inbox' : 'Enter your code'}
            </h1>
            <p className="auth__subtitle">
              {mode === 'link'
                ? `We sent a sign-in link to ${email.trim()}.`
                : `We sent a 6-digit code to ${email.trim()}.`}
            </p>

            <p className="auth__status auth__status--boxed" role="status" aria-live="polite">
              {feedback}
            </p>

            {mode === 'link' ? (
              <p className="auth__sent-note">
                Open the link on this device to finish signing in. It expires in {minutes} minutes
                and can only be used once.
              </p>
            ) : (
              <form className="auth__form" onSubmit={handleVerify} noValidate>
                <div className="auth__field">
                  <label htmlFor="auth-code">6-digit code</label>
                  <input
                    id="auth-code"
                    ref={codeRef}
                    className="auth__code-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                      if (error) setError('')
                    }}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'auth-error' : 'auth-code-hint'}
                  />
                  <p id="auth-code-hint" className="auth__hint">
                    Enter the code from your email. It expires in {minutes} minutes.
                  </p>
                </div>

                {error && (
                  <p id="auth-error" className="auth__error auth__error--block" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="auth__submit" disabled={verifying || code.length !== 6}>
                  {verifying ? 'Verifying…' : 'Verify and sign in'}
                </button>
              </form>
            )}

            {sent?.devCode && (
              <p className="auth__dev-note">
                Development server: your code is <strong>{sent.devCode}</strong>. No email was sent.
              </p>
            )}

            {mode === 'link' && error && (
              <p id="auth-error" className="auth__error auth__error--block" role="alert">
                {error}
              </p>
            )}

            <div className="auth__sent-actions">
              <button
                type="button"
                className="auth__link-button"
                onClick={() => void deliver(mode)}
                disabled={sending}
              >
                {sending ? 'Resending…' : mode === 'link' ? 'Resend link' : 'Resend code'}
              </button>
              <button type="button" className="auth__link-button" onClick={backToEmail}>
                Use a different email
              </button>
            </div>
          </>
        )}

        {stage === 'password' && (
          <>
            <button type="button" className="auth__back" onClick={backToEmail}>
              ← Back to email sign-in
            </button>
            <h1 className="auth__title">Sign in with password</h1>
            <p className="auth__subtitle">
              Use the password you added from your profile. If you haven&apos;t set one, sign in
              with a code first. Passwords are at least 12 characters when created.
            </p>

            <form className="auth__form" onSubmit={handlePassword} noValidate>
              <div className="auth__field">
                <label htmlFor="password-email">Email address</label>
                <input
                  id="password-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (error) setError('')
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'auth-error' : undefined}
                />
              </div>
              <div className="auth__field">
                <label htmlFor="password-field">Password</label>
                <input
                  id="password-field"
                  ref={passwordRef}
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (error) setError('')
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'auth-error' : undefined}
                />
              </div>

              {error && (
                <p id="auth-error" className="auth__error auth__error--block" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" className="auth__submit" disabled={passwordSubmitting}>
                {passwordSubmitting ? 'Signing in…' : 'Sign in with password'}
              </button>
            </form>

            <button type="button" className="auth__link-button auth__link-button--spaced" onClick={backToEmail}>
              Email me a code instead
            </button>
          </>
        )}

        <p className="auth__footnote">
          Sign-in codes and links expire after 10 minutes and can only be used once. Your email is
          only used to sign you in.
        </p>
      </div>
    </div>
  )
}
