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
- Rate limiting on requests, verification, and password sign-in
- Clear feedback for "sending", "sent", validation errors, resend, and expiry
- Keyboard friendly: visible labels, live-region status, focus moved to the code field or sent heading, Enter submits

### Profile & theme

- Editable display name, bio, and avatar colour
- Email is read-only; sign out from the profile page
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

The API is a normal Node service, so it can run anywhere that supports Node 22 (Render, Railway, Fly.io, a VPS). The frontend is static and can stay on GitHub Pages.

### 1. Deploy the API (Render blueprint, Brevo)

The repo includes `render.yaml`, already trimmed to the Brevo variables:

1. Create a free Brevo account, verify one sender address under **Senders & IP → Senders**, and create an API key under **SMTP & API → API Keys**. Copy the key (`xkeysib-…`).
2. Open <https://render.com/deploy?repo=https://github.com/merapalay/to-do-v1> and sign in with GitHub.
3. When prompted, set:
   - `APP_URL` — `https://merapalay.github.io/to-do-v1/`
   - `APP_ORIGIN` — the same URL
   - `BREVO_API_KEY` — the key from step 1
   - `EMAIL_FROM` — the sender address you verified in Brevo
   - `EMAIL_FROM_NAME` is prefilled; `AUTH_SECRET` is generated automatically
4. Deploy. The API is healthy when `https://<service>.onrender.com/api/health` returns `{"ok":true,"emailProvider":"brevo"}`.

On Render's free plan the service spins down when idle (the first request afterwards takes a while), and the local `data/` directory is ephemeral. Users and password hashes can reset on redeploy; magic-link sign-in still works because accounts are recreated on first verification. Use a paid instance with a persistent disk, or a database, if you need durable passwords.

To use Resend instead, add `RESEND_API_KEY` and `RESEND_FROM` in the Render dashboard and remove the Brevo variables. The server picks the provider automatically.

### 2. Point the frontend at the API

The Pages workflow builds with the `VITE_API_BASE_URL` repository variable.

```bash
gh variable set VITE_API_BASE_URL --body "https://<service>.onrender.com"
gh workflow run "Deploy to GitHub Pages"
```

Or set it in **GitHub → Settings → Secrets and variables → Actions → Variables**, then re-run the workflow. The build fails with a clear message if the variable is missing, so Pages never deploys a frontend that has no API.

### Alternative: one service

`npm start` serves both `dist/` and `/api`. If you deploy the Render service as the whole app instead of splitting it:

- Set `APP_URL` and `APP_ORIGIN` to the Render URL.
- No `VITE_API_BASE_URL` is needed; the frontend uses relative `/api` calls.

## How the data works

The server and the browser own different pieces:

| Where | Key / file | Contents |
| --- | --- | --- |
| Server | `data/users.json` | Email, display name, optional password hash |
| Server | memory | Pending codes/links (10 minutes) |
| Browser | `to-do.session.v2` | Session token and signed-in user |
| Browser | `to-do.profiles.v1` | Profile details per email |
| Browser | `to-do.v1.<email>` | Personal tasks per email |
| Browser | `to-do.groups.v1` | Groups, members, and shared tasks |
| Browser | `to-do.theme.v2` | Light or dark preference |

- Sign-in is real: the server generates the code, emails it, and signs a 30-day session token. Passwords are stored as scrypt hashes.
- Tasks, profiles, and groups are still stored in this browser. That means group sharing currently works across different accounts **on the same device**, not across devices. Moving groups and tasks to the API is the next step for true multi-device sharing.
- First sign-in seeds a friendly starter task list and a sample **Weekend Crew** group. Join it with invite code **SUNNY42**, or create your own.
- To start over, clear the site's storage (and delete `data/users.json` locally).

## Security notes

- Set a long random `AUTH_SECRET` in production; the API refuses to start without one when `NODE_ENV=production`.
- Codes are stored hashed, never in plain text, and are single-use with a 10-minute expiry and an attempt limit.
- The session token is a signed JWT kept in `localStorage`, sent as `Authorization: Bearer …`. Serve the app over HTTPS.
- CORS only allows the origins listed in `APP_ORIGIN`.
- Changing a password does not revoke already-issued session tokens; they expire after 30 days. Add a token version or store sessions server-side if you need immediate revocation.
- The in-memory rate limiter and challenge store assume a single API instance. Use Redis or a database if you scale horizontally.

## Notes

- Drag-to-reorder uses the native HTML5 drag-and-drop API, so it works with a mouse or trackpad. The handle is hidden on small touch screens.
- The app uses hash routing (`#/tasks`, `#/groups`) so it works when served from any static path.
