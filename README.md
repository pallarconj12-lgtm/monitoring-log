# Job Order Log — Vercel + Upstash

A real, deployed version of the job order log. The page (`index.html`) is
static; `api/jobs.js` is a Vercel serverless function that reads/writes the
job list to Upstash Redis, so everyone who opens the URL sees the same
live data — no Claude artifact involved.

## What's in here
- `index.html` — the app, now gated behind a login screen. Talks to
  `/api/jobs` for row data and `/api/auth` for login/logout/user management.
- `api/jobs.js` — serverless function: `GET` returns all rows, `PUT` saves
  the full row list. Requires a valid session token.
- `api/auth.js` — login, logout, and account management (create/list/delete
  users). Creating accounts is restricted to the super admin.
- `lib/auth.js` — shared helpers: password hashing, session tokens, the
  bootstrap super admin.
- `package.json` — the one dependency (`@upstash/redis`).

## Login & accounts
There's now a login screen — nobody can view or edit the log without an
account. Three roles:

- **Super admin** — the only role that can create or remove accounts (staff
  or admin), via the "Manage Users" button. Can also edit/delete/lock/unlock
  any row, same as admin.
- **Admin** — full edit/delete access to every row, including ones staff
  have locked. Cannot manage accounts.
- **Staff** — can view every row and add new rows. While a row they added
  is still unlocked they can keep editing it; once they hit **Save** on
  that row (or an admin locks it), the row becomes read-only for them —
  only an admin/super admin can change it after that. Staff can't delete
  rows, and any row that already existed before their session is locked to
  them by default.

Admins and the super admin see a small 🔒/🔓 button on each row to lock or
unlock it manually — e.g. to let a staff member fix something they already
saved.

The first time the app runs (empty user list), it auto-creates one super
admin account so you have a way in:
- Username: `admin`, Password: `admin123` — **unless** you set the
  `SUPERADMIN_USER` / `SUPERADMIN_PASS` env vars in Vercel before first
  run, in which case those are used instead (recommended).

Sessions last 7 days and are stored in the same Redis database, as
`jo-session:<token>` keys with a TTL. Users are stored under the
`jo-users` key. Passwords are hashed with `scrypt` + a per-user random
salt — never stored in plain text. The staff lock/unlock rules are
enforced server-side in `api/jobs.js`, not just hidden in the UI.

## Deploy steps

**1. Push this folder to a GitHub repo**
```bash
cd job-order-log-app
git init
git add .
git commit -m "Job order log"
git remote add origin <your-empty-repo-url>
git push -u origin main
```

**2. Create the Redis database**
Easiest path — do it from inside Vercel:
- In your Vercel project → **Storage** tab → **Create Database** → choose
  **Upstash for Redis** (or "KV") → connect it to this project.
- Vercel auto-injects the env vars for you (`KV_REST_API_URL` /
  `KV_REST_API_TOKEN`) — `api/jobs.js` already reads those.

Or standalone at upstash.com:
- Create a free Redis database → copy the **REST URL** and **REST TOKEN**.
- Add them to the Vercel project as env vars named
  `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

**3. Import the repo into Vercel**
- vercel.com → **Add New → Project** → pick your repo.
- Framework preset: **Other** (no build step needed).
- Deploy.

That's it — your live URL will be something like
`https://job-order-log-yourname.vercel.app`, and every row anyone adds is
saved in Upstash, visible to anyone with the link, immediately.

## Notes
- All rows live under a single Redis key (`job-orders`), matching how the
  data was stored in the Claude artifact — so it's a straight swap, not a
  schema change.
- This is a lightweight auth setup suited to a small internal team (a
  handful of named accounts), not a full identity system — no password
  reset flow, no email verification. For anything more sensitive, layer
  Vercel's Deployment Protection on top too.
