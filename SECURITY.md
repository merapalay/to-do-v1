# Security policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately through GitHub's
[security advisories](https://github.com/merapalay/to-do-v1/security/advisories/new).

Do not open a public issue for a security problem. Include the affected
version or commit, steps to reproduce, and the impact you expect. You can
expect an acknowledgement within a few days.

## Supported versions

The `main` branch is the only supported version. Security fixes are applied
there; older commits are not maintained.

## What this app does to stay secure

- Server-side sessions with short-lived access tokens and rotating refresh
  tokens, stored in `HttpOnly`, `Secure` cookies.
- Argon2id password hashing, with transparent upgrade of legacy scrypt hashes.
- Have I Been Pwned k-anonymity checks for new passwords.
- CSRF double-submit tokens plus strict `Origin` validation for writes.
- Strict input validation (Zod), small JSON body limits, and generic errors
  that avoid account enumeration.
- Rate limits on sign-in requests, verification, refresh, password sign-in,
  and account data operations.
- Security headers including a strict CSP, `frame-ancestors 'none'`, HSTS in
  production, and `no-store` API responses.
- Append-only audit logging of security events without secrets or task
  content.
- Account data export and account deletion.

## Deployment checklist

- [ ] `AUTH_SECRET` is 32+ random characters and never committed.
- [ ] `NODE_ENV=production` and HTTPS are enabled.
- [ ] A real email provider (Brevo or Resend) is configured; the console
      provider is not used in production.
- [ ] `APP_URL` and `APP_ORIGIN` match the deployed frontend.
- [ ] The service has a persistent disk or database if accounts must survive
      redeploys.
- [ ] Logs and the `data/` directory are not exposed publicly.
