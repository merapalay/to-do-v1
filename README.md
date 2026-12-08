# TO_DO_v1

A playful little to-do app with shared groups, a dashboard, and passwordless sign-in. Built with Vite, React, and TypeScript.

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
- Every group gets an invite code — a friend signs in with a different email and joins with that code
- Shared task list with **assignee**, due date, and priority
- Assignee pills, member list with open-task counts, and per-group progress
- Only groups you belong to appear in your list — other groups stay hidden until you join with their code

### Auth

- Centered, mobile-responsive login screen
- **Email magic link** (default) or **6-digit OTP code**, plus an optional password fallback
- Clear feedback for "sending", "sent", validation errors, resend, and expiry copy
- Keyboard friendly: visible labels, live-region status, focus moved to the code field or sent heading, Enter submits
- Demo inbox shows the code / opens the link, since this build has no backend

### Profile & theme

- Editable display name, bio, and avatar colour
- Email is read-only; sign out from the profile page
- Light theme by default (green / coral / blue palette) with an optional dark theme that persists

## Getting started

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

```bash
npm run build     # type-check + production bundle into dist/
npm run preview   # serve the production build locally
```

## Deployment

The production build is static, and `vite.config.ts` uses relative asset paths so it works on GitHub Pages or any static host. Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages.

```bash
npm run build
# deploy the dist/ folder to any static host
```

## How the data works

Everything is stored in this browser — there is no server and no real email delivery.

| Key | Contents |
| --- | --- |
| `to-do.session` | Signed-in email |
| `to-do.profiles.v1` | Profile details per email |
| `to-do.v1.<email>` | Personal tasks per email |
| `to-do.groups.v1` | Groups, members, and shared tasks |
| `to-do.theme.v2` | Light or dark preference |

- First sign-in seeds a friendly starter task list and a sample **Weekend Crew** group.
- Join that sample group with invite code **SUNNY42**, or create your own and share its code.
- Sign out and sign in with another email to play the friend joining a group. Groups are shared across accounts on the same browser.
- To start over, clear the site's storage.

## Notes

- Drag-to-reorder uses the native HTML5 drag-and-drop API, so it works with a mouse or trackpad. The handle is hidden on small touch screens.
- Authentication is simulated in the browser: no accounts are created and no email is sent. Wire `useAuth` and `LoginPage` up to a real provider when you add a backend.
- The app uses hash routing (`#/tasks`, `#/groups`) so it works when served from any static path.
