# AGENTS.md

Repo: Revo Member Tracker (Astro 6 + SolidJS + Bun; PostgreSQL for tracker data, announcements and Better Auth accounts). No Next.js code remains.
Hosted at `revotracker.dvcklab.com`. See `README.md` for the product overview, `ADMIN_DASHBOARD.md` for the admin UI and `MIGRATION.md` for the completed migration notes.

## Quick start

```bash
bun install
# .env must define DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, PUBLIC_BASE_URL,
# DATA_API, TRACKER_API_URL, ADMIN_API_URLS, ADMIN_API_TOKEN and optional RESEND_API_KEY
bun run dev        # http://localhost:4321 (blocks; use dev:bg from an agent)
bun run dev:bg     # starts Astro dev detached, waits for HTTP ready, then returns
bun run dev:stop   # stops the server started by dev:bg
bun run typecheck  # astro check
bun run test       # bun test tests
bun run build      # Astro standalone build
bun run start      # node dist/server/entry.mjs
bun run smoke      # Playwright smoke test against http://127.0.0.1:4120
```

Database: PostgreSQL via `DATABASE_URL`. `bun run typecheck`, `bun run lint` (alias of typecheck) and `bun run test` exist; CI runs them plus `scripts/test-fetch-streets.mjs` and `scripts/test-streaming.mjs`.

## Repo layout (entrypoints that matter)

- `src/pages/` — Astro pages and server endpoints.
  - `index.astro` — live overview map (Solid `Replay` island).
  - `gyms/index.astro` and `gyms/[name].astro` — gym directory and detail pages.
  - `auth/sign-in.astro`, `auth/sign-up.astro` — auth forms (`AuthForms.tsx`).
  - `account.astro`, `account/gympreferences.astro` — account management; redirect when signed out.
  - `admin/*.astro` — admin pages guarded by `src/middleware.ts` (`NODE_ENV === "development"` bypass in development only; production requires `isAdmin`).
  - `updates/`, `support.astro`, `about.astro`, `how-to-use.astro`, `404.astro`, `error.astro`.
  - `api/auth/[...all].ts` — Better Auth handler.
  - `api/account/` — sign-in/up, email/password, gym preferences.
  - `api/admin/proxy.ts` — admin reverse proxy; allowlist via `ADMIN_API_URLS` (fallback `PUBLIC_ADMIN_API_URL`, default `http://localhost:3001`), forwards `ADMIN_API_TOKEN` as Bearer.
  - `api/admin/gyms/` — gym CRUD endpoints, Zod-validated and admin-gated.
  - `api/updates.ts`, `api/support.ts`, `api/refresh.ts`, `api/db/gyminfo.ts`, `api/db/gym-history.ts`.
  - `sitemap.xml.ts`, `robots.txt.ts`, `opengraph-image.ts`.
- `src/layouts/Page.astro` — shared header/footer/metadata/session state; `AdminPage.astro` adds admin chrome.
- `src/components/` — Solid islands ported from the old Next app: `Replay`, `Directory`, `Detail`, `AuthForms`, `SupportForm`, `CreateUpdateForm`, `UpdateCard`, `Toaster`, `ui.tsx`, and `components/admin/*`.
- `src/lib/` — shared helpers: `data.ts` (data-service reads), `gym-hours.ts`, `replay-map.ts`, `postcodeData.ts`, `revo-location.ts`, `sortGyms.ts`, `markdown.ts`, `session.ts`, `auth.ts`, `security.ts`, `server/tracker-db.ts`, `server/admin-users.ts`, `server/gym-history.ts`.
- `src/db/` — Drizzle PostgreSQL pool and Better Auth tables (`user`, `session`, `account`, `verification`).
- `src/middleware.ts` — security headers/CSP, bot filtering and rate limiting from the old `proxy.ts`, HTTPS redirect, and `/admin` session guard.
- `src/styles/` — copied design tokens, map and replay CSS.
- `src/app/gyms/_types.ts` — shared gym types (kept at this path because existing imports use `../app/gyms/_types`).
- `public/` — static assets, service worker, icons, splash screens, OG image, `manifest.json`.
- `scripts/` — `seed-announcement.ts` (imports `../src/lib/server/tracker-db`), `import-auth.mjs`, `fetch-streets.mjs`, `test-fetch-streets.mjs`, `test-solid-auth.mjs`, `test-streaming.mjs`, `benchmark.mjs`.
- `deploy/oracle/` — production Compose/Caddy/Traefik files. `accounts` service was removed; the Astro `web` service now owns auth and all pages.
- `compose.solid.yml` / `Caddyfile` — local full stack (PostgreSQL, data service, web, Caddy on `:4120`).

## Gotchas

- **Auth is Better Auth** (email/password) with Drizzle on PostgreSQL. `src/lib/auth.ts` uses the base URL and loopback origin fallbacks; remove `nextCookies` if copying old code from git history, it is Next-only. Forms call `/api/account/sign-in`/`sign-up` which rate-limit and forward to `auth.handler` so cookies are set correctly.
- **`gymPreferences` is read directly from the `user` table** in `src/lib/session.ts` because it is not a Better Auth `additionalFields` entry. `isAdmin` is an additional field.
- **Admin access** is enforced in `src/middleware.ts` for `/admin` paths, and again inside admin API routes via `requireAdmin()` in `src/lib/session.ts`. In development (`NODE_ENV === "development"`) admin pages bypass the session check, matching the old Next layout.
- **CSP and security headers** are set on every response by `src/middleware.ts`. External fetches in browser code must be same-origin or go through `/api/admin/proxy`; Caddy only reverse-proxies and caches fonts.
- **Astro CSRF origin checking is disabled** (`security.checkOrigin: false` in `astro.config.mjs`) to match the old API behavior. Sensitive endpoints enforce their own origin checks (`gym-preferences`, admin user mutations) and Better Auth validates its own origins.
- **Bot filter/rate limiter** in `src/middleware.ts` blocks `curl`, Playwright, etc. unless `TRUSTED_IPS` includes the address. Use a browser-like User-Agent for manual checks against the Compose stack. It is in-process memory, not shared across replicas.
- **Rate limits** in `src/lib/security.ts`: sign-up 5/15m, sign-in 10/15m. They are per-instance.
- **`/api/admin/proxy`** maps the public `https://revotrackerapi.dvcklab.com` base URL to `DATA_API` server-side; allowed base URLs are controlled by `ADMIN_API_URLS`. Admin UI default comes from `ADMIN_API_URLS` (skipping internal `data`/`web` hosts) or `PUBLIC_ADMIN_API_URL`.
- **Data service endpoints** in the Astro app: `/snapshot`, `/gyms/replay`, `/gyms/:id/:date`, `/admin/*` come from the sibling `../api` worktree. Keep `DATA_API`/`TRACKER_API_URL` pointed at it.
- **Database helpers** in `src/lib/server/tracker-db.ts` use `pg.Pool`; schema SQL is in `../api/migration/schema.sql` and `scripts/auth-postgres.sql`. There is no migrations directory.
- **Service worker** is `public/sw.js` (cache version v9); it skips `/api/`, `/auth/`, search/form query URLs, and caches static assets. Update the version when static caching changes.
- **Docker**: root `Dockerfile` is a multi-stage Bun/Node 24 build; runtime starts `dist/server/entry.mjs` on `PORT=4110`, non-root `node`. `compose.solid.yml` runs PostgreSQL + data + web + Caddy (`:4120`). Production files live in `deploy/oracle/`; the `accounts.env` file is still used as the web service env file for compatibility.
- **No `typecheck` framework script differences**: `bun run typecheck` and `bun run lint` both run `astro check`. Use `bunx tsc --noEmit` only if you need raw TypeScript checking; `astro check` is authoritative.
- **Tests**: `tests/chart.test.mjs` tests pure chart helpers in `src/lib/chart-data.ts` (do not import `.tsx` in Bun tests; JSX runtime differs). `tests/relocation.test.mjs` mocks `fetch` for the snapshot path. `tests/smoke.mjs` needs the Compose stack on `:4120`.

## Conventions

- Server endpoints live under `src/pages/api/` as Astro `APIRoute` modules; validate input with Zod and gate admin routes with `requireAdmin`.
- Solid components use `class` (not `className`) and Solid signal primitives; keep island boundaries small and omit React-only libs.
- Styling uses utility-first Tailwind + HSL semantic tokens; never use raw hex in components. Reuse `src/components/ui.tsx` primitives and existing `Card`/`Button`/`Badge`.
- Icons come from `lucide-solid`.
- Dates/times use `dayjs` with UTC/timezone plugins or `Intl.DateTimeFormat` with gym timezone.

## Don't touch without confirming

- `src/middleware.ts` security headers, bot filter and admin guard.
- `src/lib/auth.ts` secret/base URL/origin handling.
- `src/lib/security.ts` rate-limit behavior.
- `Dockerfile`, `compose.solid.yml`, `deploy/oracle/*` and Caddy routing for the production stack.
- `scripts/import-auth.mjs` (read-only source, target must be empty).
