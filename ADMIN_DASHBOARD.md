# Revo Tracker Admin Dashboard

The admin section at `/admin/*` is part of the Astro/Solid app. Pages are guarded by `src/middleware.ts` and admin API routes call `requireAdmin()` in `src/lib/session.ts`.

| Page | Purpose |
|---|---|
| `/admin/diagnostics` | Run backend API calls and maintenance scripts through `/api/admin/proxy`, with SSE logs, progress and a JSON result viewer. |
| `/admin/logs` | Scrape log browser and live API server log stream. |
| `/admin/reports` | Stat audit report list and repair proposal browser. |
| `/admin/gyms` | Gym metadata CRUD backed directly by PostgreSQL through server endpoints. |
| `/admin/users` | Better Auth account search, edit, delete and admin toggle. |

## Files

- Pages: `src/pages/admin/*.astro`
- Shell and sidebar: `src/layouts/AdminPage.astro`, `src/components/admin/AdminSidebar.astro`
- Admin islands: `src/components/admin/*.tsx`
- Proxy: `src/pages/api/admin/proxy.ts`
- Gym CRUD: `src/pages/api/admin/gyms/index.ts` and `src/pages/api/admin/gyms/[id].ts`
- Server helpers: `src/lib/server/admin-users.ts`, `src/lib/server/tracker-db.ts`, `src/lib/server/gym-schema.ts`
- Base URL selection: `src/components/admin/base.ts`

## Security

- `/admin` pages require an authenticated Better Auth session with `isAdmin` in production (`NODE_ENV !== "development"` bypasses the page guard for local work).
- Admin API routes require `requireAdmin()` and trusted origins for state-changing requests.
- `/api/admin/proxy` allows only configured backend bases from `ADMIN_API_URLS` (or `PUBLIC_ADMIN_API_URL`), forwards `ADMIN_API_TOKEN` as a Bearer token server-side, and exposes only the allowlisted paths to the browser.
- The public browser never receives `ADMIN_API_TOKEN`.

## Backend configuration

Set `ADMIN_API_TOKEN` to the backend admin token and `ADMIN_API_URLS` to a comma-separated allowlist (for example `http://data:4111,https://revotrackerapi.dvcklab.com`). If `ADMIN_API_URLS` is unset, `PUBLIC_ADMIN_API_URL` is used, then `http://localhost:3001`.

The admin backend is the sibling `Revo-Tracker-API` service. Streaming endpoints include `/admin/logs/stream`, `/admin/gyms/update-stream`, `/admin/gyms/stats/update-stream`, `/admin/gyms/stats/latest-stream` and `/admin/gyms/trends/generate-stream`.

## Local use

```bash
bun install
bun run dev
```

Open `http://localhost:4321/admin/diagnostics` in development. To test the production guard locally, sign in with an account whose `is_admin` is true and use `NODE_ENV=production`.

To make a user an admin:

```sql
UPDATE "user" SET is_admin = true WHERE email = 'you@example.com';
```

## Event protocol

SSE endpoints emit `data: <json>` frames separated by a blank line. Event types are `progress`, `log`, `result`, `error` and `done`; keep-alive comments are sent as `: keep-alive`. The shared reader lives in `src/components/admin/sse.ts`.
