import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

type Mode = 'link' | 'code'
type Stage = 'email' | 'sent' | 'password'

interface LoginPageProps {
  onSignIn: (email: string) => void
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}

function makeCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

export function LoginPage({ onSignIn }: LoginPageProps) {
  const [mode, setMode] = useState<Mode>('link')
  const [stage, setStage] = useState<Stage>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [generatedCode, setGeneratedCode] = useState('')
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [copied, setCopied] = useState(false)

  const emailRef = useRef<HTMLInputElement>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const sentHeadingRef = useRef<HTMLHeadingElement>(null)
  const sendTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (sendTimer.current !== null) window.clearTimeout(sendTimer.current)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (stage === 'sent') {
        if (mode === 'code') codeRef.current?.focus()
        else sentHeadingRef.current?.focus()
      } else if (stage === 'password') {
        passwordRef.current?.focus()
      } else if (stage === 'email' && error) {
        emailRef.current?.focus()
      }
    }, 60)
    return () => window.clearTimeout(timer)
  }, [stage, mode, error])

  function deliver(nextMode: Mode) {
    const trimmed = email.trim()
    setSending(true)
    setError('')
    setCopied(false)
    setFeedback(nextMode === 'link' ? 'Sending your magic link…' : 'Sending your sign-in code…')

    if (sendTimer.current !== null) window.clearTimeout(sendTimer.current)
    sendTimer.current = window.setTimeout(() => {
      const nextCode = makeCode()
      setGeneratedCode(nextCode)
      setCode('')
      setMode(nextMode)
      setStage('sent')
      setSending(false)
      setFeedback(
        nextMode === 'link'
          ? `Magic link sent to ${trimmed}. Open it below to finish signing in.`
          : `We sent a 6-digit code to ${trimmed}. Enter it below.`,
      )
    }, 700)
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isValidEmail(email)) {
      setError('Enter a valid email address, like you@example.com.')
      setFeedback('')
      return
    }
    deliver(mode)
  }

  function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (code.length !== 6) {
      setError('Enter all six digits of the code.')
      return
    }
    if (code !== generatedCode) {
      setError("That code doesn't match. Check the demo inbox and try again.")
      return
    }
    onSignIn(email.trim())
  }

  function handlePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isValidEmail(email)) {
      setError('Enter a valid email address first.')
      return
    }
    if (password.length < 8) {
      setError('Passwords need at least 8 characters in this demo.')
      return
    }
    onSignIn(email.trim())
  }

  function backToEmail() {
    setStage('email')
    setError('')
    setFeedback('')
    setCode('')
    setPassword('')
    setGeneratedCode('')
    setCopied(false)
  }

  function switchMode(nextMode: Mode) {
    setMode(nextMode)
    setError('')
    setFeedback('')
    setCopied(false)
  }

  async function copyCode() {
    if (!generatedCode) return
    try {
      await navigator.clipboard.writeText(generatedCode)
      setCopied(true)
      setFeedback('Code copied to your clipboard.')
    } catch {
      setError('Copy failed — select the code above and copy it manually.')
    }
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
              >
                <span aria-hidden="true">✉️</span> Magic link
              </button>
              <button
                type="button"
                className="auth__mode"
                aria-pressed={mode === 'code'}
                onClick={() => switchMode('code')}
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
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'auth-email-error' : 'auth-email-hint'}
                />
                <p id="auth-email-hint" className="auth__hint">
                  We&apos;ll send a {methodLabel} — no password needed.
                </p>
                {error && (
                  <p id="auth-email-error" className="auth__error" role="alert">
                    {error}
                  </p>
                )}
              </div>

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
              <div className="auth__demo-inbox">
                <span className="auth__demo-label">Demo inbox · no real email is sent</span>
                <p>This button stands in for clicking the link in your inbox.</p>
                <button type="button" className="auth__submit" onClick={() => onSignIn(email.trim())}>
                  Open the magic link
                </button>
              </div>
            ) : (
              <>
                <div className="auth__demo-inbox">
                  <span className="auth__demo-label">Demo inbox · your code</span>
                  <strong className="auth__code-display" aria-label={`Your code is ${generatedCode}`}>
                    {generatedCode.split('').join(' ')}
                  </strong>
                  <button type="button" className="auth__copy" onClick={copyCode}>
                    {copied ? 'Copied!' : 'Copy code'}
                  </button>
                </div>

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
                      aria-describedby={error ? 'auth-code-error' : 'auth-code-hint'}
                    />
                    <p id="auth-code-hint" className="auth__hint">
                      Tip: the demo code is shown above — no email needed.
                    </p>
                    {error && (
                      <p id="auth-code-error" className="auth__error" role="alert">
                        {error}
                      </p>
                    )}
                  </div>
                  <button type="submit" className="auth__submit" disabled={code.length !== 6}>
                    Verify and sign in
                  </button>
                </form>
              </>
            )}

            <div className="auth__sent-actions">
              <button type="button" className="auth__link-button" onClick={() => deliver(mode)} disabled={sending}>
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
              ← Back to magic link
            </button>
            <h1 className="auth__title">Sign in with password</h1>
            <p className="auth__subtitle">
              Use your email and password. In this demo, any password with 8 or more characters works.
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
                />
              </div>
              <div className="auth__field">
                <label htmlFor="password-field">Password</label>
                <input
                  id="password-field"
                  ref={passwordRef}
                  type="password"
                  autoComplete="current-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (error) setError('')
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'password-error' : undefined}
                />
                {error && (
                  <p id="password-error" className="auth__error" role="alert">
                    {error}
                  </p>
                )}
              </div>
              <button type="submit" className="auth__submit">
                Sign in with password
              </button>
            </form>
          </>
        )}

        <p className="auth__footnote">
          Demo build: authentication is simulated in your browser. No accounts are created and no
          email is sent.
        </p>
      </div>
    </div>
  )
}
