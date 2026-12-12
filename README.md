# TO_DO_v1

A playful little to-do app with shared groups, a dashboard, and real passwordless sign-in. Built with Vite, React, and TypeScript, with a small Node/Express API for email authentication.

## Features

### Tasks

- Add tasks with a due date and **Low / Medium / High** priority
- Check tasks off with an animated checkbox
- Inline editing (double-click a task, or use the ✎ button)
- Filters for **All / Active / Done**, plus one-click **Clear done**
- Drag the ⠿ handle to reorder; order is saved
- Due date badges: Today, Tomorrow, upcoming, or overdue

### Dashboard

- Greeting with a progress ring for your personal list
- Stat cards for open tasks, group tasks, overdue items, and groups
- **Up next**: the five nearest tasks across your list and groups, with one-click complete
- Group overviews with progress bars and member avatars

### Groups

- Create a group with a name, emoji, and colour
- Every group gets an invite code — a friend joins with that code
- Shared task list with **assignee**, due date, and priority
- Assignee pills, member list with open-task counts, and per-group progress
- Only groups you belong to appear in your list — other groups stay hidden until you join with their code

### Auth

- Centered, mobile-responsive login screen
- **Real email magic link** (default) or **6-digit email code**, delivered through Resend or Brevo
- Optional password fallback: set one from your profile once you're signed in
- Codes and links expire after 10 minutes, are single-use, and lock out after 5 wrong attempts
- Rate limiting on requests, verification, refresh, and password sign-in
- Short-lived access token plus rotating refresh token in **HttpOnly, Secure cookies** — no tokens in `localStorage`
- Passwords hashed with **Argon2id** (scrypt hashes from older accounts upgrade on next sign-in)
- New and changed passwords are checked against **Have I Been Pwned** using k-anonymity
- CSRF double-submit token, strict origin checks, and hardened security headers
- Account data export and account deletion from the profile page
- Clear feedback for "sending", "sent", validation errors, resend, and expiry
- Keyboard friendly: visible labels, live-region status, focus moved to the code field or sent heading, Enter submits

### Profile & theme

- Editable display name, bio, and avatar colour
- Email is read-only; sign out from the profile page
- Active-session list with "sign out other devices"
- Download your account data, or delete your account and local data
- Light theme by default (green / coral / blue palette) with an optional dark theme that persists

## Getting started

Requires Node 22 or newer.

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run dev:api           # terminal 1: API on http://localhost:8787
npm run dev               # terminal 2: Vite on http://localhost:5173
```

Open http://localhost:5173. The default `.env` uses the **console email provider**, so sign-in codes are printed in the API terminal and, with `DEV_SHOW_CODE=true`, shown on the login screen as a development note. No email is sent locally.

```bash
npm run build     # type-check + production bundle into dist/
npm start         # serve dist/ + the API from one Node process
npm run preview   # preview just the static build (no API)
npm test          # security/auth API tests (node:test)
```

## Email setup

Pick one provider and put its keys in `.env` (or your host's environment). `EMAIL_PROVIDER` is optional; it is inferred from whichever API key is present.

### Resend

```dotenv
RESEND_API_KEY=re_...
RESEND_FROM=TO_DO_v1 <sign-in@yourdomain.com>
```

Resend requires a **verified domain** before it will deliver to arbitrary addresses. Without one, it only sends to the email address on your Resend account. Verify the domain in the Resend dashboard and use an address on it for `RESEND_FROM`.

### Brevo

```dotenv
BREVO_API_KEY=xkeysib-...
EMAIL_FROM=you@example.com
EMAIL_FROM_NAME=TO_DO_v1
```

Brevo can verify a **single sender address**, so a domain is not required. Verify the sender in Brevo, then use it for `EMAIL_FROM`.

### Local console

```dotenv
EMAIL_PROVIDER=console
DEV_SHOW_CODE=true
```

Never enable the console provider in production: `EMAIL_PROVIDER=console` is ignored when `NODE_ENV=production` unless `ALLOW_CONSOLE_EMAIL=true`, and the API returns `503` when no provider is configured.

## Deployment

The API is a normal Node service, so it can run anywhere that supports Node 22 (Render, Railway, Fly.io, a VPS). The **recommended** deployment is a single Render service that serves both `dist/` and `/api`: cookies stay first-party, and the strict CSP, CSRF, and origin checks work without compromises.

### 1. Deploy the whole app on Render (recommended)

The repo includes `render.yaml`:

1. Create a free Brevo account, verify one sender address under **Senders & IP → Senders**, and create an API key under **SMTP & API → API Keys**. Copy the key (`xkeysib-…`).
2. Open <https://render.com/deploy?repo=https://github.com/merapalay/to-do-v1> and sign in with GitHub.
3. When prompted, set:
   - `APP_URL` — your Render URL, e.g. `https://to-do-v1.onrender.com`
   - `APP_ORIGIN` — the same URL
   - `BREVO_API_KEY` — the key from step 1
   - `EMAIL_FROM` — the sender address you verified in Brevo
   - `EMAIL_FROM_NAME` is prefilled; `AUTH_SECRET` is generated automatically
4. Deploy. The API is healthy when `https://<service>.onrender.com/api/health` returns `{"ok":true}`.

`npm start` serves `dist/` and the API from one process, so no `VITE_API_BASE_URL` is needed.

On Render's free plan the service spins down when idle (the first request afterwards takes a while), and the local `data/` directory is ephemeral. Users, sessions, and password hashes can reset on redeploy. Use a paid instance with a persistent disk, or a database, if you need durable accounts.

To use Resend instead, add `RESEND_API_KEY` and `RESEND_FROM` in the Render dashboard and remove the Brevo variables. The server picks the provider automatically.

### 2. Optional: split frontend and API

You can still host the static build on GitHub Pages and the API on Render, but browser cookie rules make this less reliable:

- Set `COOKIE_SAMESITE=none` on the API (requires HTTPS). Browsers that block third-party cookies — Safari by default, Chrome in Incognito — may reject the session cookies entirely.
- Set `APP_URL` and `APP_ORIGIN` to the Pages URL, and set the `VITE_API_BASE_URL` repository variable to the Render URL:

```bash
gh variable set VITE_API_BASE_URL --body "https://<service>.onrender.com"
gh workflow run "Deploy to GitHub Pages"
```

The build fails with a clear message if the variable is missing, so Pages never deploys a frontend that has no API. The API returns the CSRF token in the auth response body specifically so a separately hosted frontend can echo it back; it cannot read the API domain's cookie.

## How the data works

The server and the browser own different pieces:

| Where | Key / file | Contents |
| --- | --- | --- |
| Server | `data/users.json` | Email, display name, Argon2id password hash |
| Server | `data/sessions.json` | Hashed refresh tokens, session metadata, revocation state |
| Server | `data/audit.log` | Append-only security events (no secrets or task content) |
| Server | memory | Pending codes/links (10 minutes) |
| Browser | `td_at`, `td_rt`, `td_csrf` cookies | Session (HttpOnly) and CSRF token |
| Browser | `to-do.profiles.v1` | Profile details per email |
| Browser | `to-do.v1.<email>` | Personal tasks per email |
| Browser | `to-do.groups.v1` | Groups, members, and shared tasks |
| Browser | `to-do.theme.v2` | Light or dark preference |

- Sign-in is real: the server generates the code, emails it, and issues short-lived access and rotating refresh cookies. Passwords are stored as Argon2id hashes.
- Tasks, profiles, and groups are still stored in this browser. That means group sharing currently works across different accounts **on the same device**, not across devices. Moving groups and tasks to the API is the next step for true multi-device sharing.
- First sign-in seeds a friendly starter task list and a sample **Weekend Crew** group. Join it with invite code **SUNNY42**, or create your own.
- To start over, clear the site's storage and delete the server's `data/` directory.

## Security notes

- `AUTH_SECRET` must be at least 32 characters in production; the API refuses to start otherwise.
- Codes are stored hashed, never in plain text, and are single-use with a 10-minute expiry and an attempt limit.
- Sessions use a short-lived HS256 access token (10 minutes) and a rotating refresh token (30 days), both in `HttpOnly` cookies. Reusing a rotated refresh token revokes the whole session as a theft signal.
- All state-changing cookie requests require a CSRF token and an approved `Origin`. The API never returns tokens to JavaScript.
- Security headers include a strict CSP, `frame-ancestors 'none'`, `nosniff`, HSTS in production, and `no-store` on API responses.
- Passwords are Argon2id; changing one signs out the other sessions. New passwords are checked against Have I Been Pwned via k-anonymity (fail-open when the service is unreachable).
- Account export and deletion are authenticated; deletion re-checks the password or a recent sign-in.
- CORS only allows the origins listed in `APP_ORIGIN`, and never uses a wildcard.
- The in-memory rate limiter and challenge store assume a single API instance. Use Redis or a database if you scale horizontally.
- Report a vulnerability via the contact in `SECURITY.md` / `/.well-known/security.txt`.

## Notes

- Drag-to-reorder uses the native HTML5 drag-and-drop API, so it works with a mouse or trackpad. The handle is hidden on small touch screens.
- The app uses hash routing (`#/tasks`, `#/groups`) so it works when served from any static path.
