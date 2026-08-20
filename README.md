# Job Order Log — Vercel + Upstash

A real, deployed version of the job order log. The page (`index.html`) is
static; `api/jobs.js` is a Vercel serverless function that reads/writes the
job list to Upstash Redis, so everyone who opens the URL sees the same
live data — no Claude artifact involved.

## What's in here
- `index.html` — the app (same design as before), now talking to `/api/jobs`
  instead of Claude's artifact storage.
- `api/jobs.js` — serverless function: `GET` returns all rows, `PUT` saves
  the full row list.
- `package.json` — the one dependency (`@upstash/redis`).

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
- There's no login/access control — anyone with the URL can view and edit
  every row. Add Vercel's password protection (Project → Settings →
  Deployment Protection) if that matters to you.
- All rows live under a single Redis key (`job-orders`), matching how the
  data was stored in the Claude artifact — so it's a straight swap, not a
  schema change.
