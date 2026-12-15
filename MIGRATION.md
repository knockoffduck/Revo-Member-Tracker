# Single-server migration

The two migration/astro-solid worktrees are siblings named web and api. Main stays available for rollback. This is a staged migration. Keep the existing production ingress and databases intact until the cutover checks pass.

## What runs here

Caddy listens on loopback port 4120. It serves locally mounted tiles, compresses responses and sends public HTML and assets to the Astro Node server. Solid hydrates the replay, gym directory and detail views. Tailwind uses the existing design tokens, fonts and map styles. The chart uses SVG and D3 shape functions. Leaflet and Supercluster load on demand. Floor plans come from a fixed catalogue of official URLs and are cached on the server after the first request.

The Next.js service handles Better Auth, account management, admin, updates, informational pages, support and Next client navigation during the transition. Account tables use PostgreSQL and Drizzle. Caddy preserves the public host. The Astro server asks the account service for preferences only when a session cookie exists. HTML stays out of the service worker cache.

The Bun/Hono service serves snapshots, completed local-hour averages, historical dates and trends from PostgreSQL. The importer reads the existing tracker API and PocketBase. Keep those two services on this machine during migration. Compose does not provision the original scraper or PocketBase. Only the gateway publishes a host port. No Cloudflare service or CDN is required.

## Start a new rehearsal

Run from web. Generate secrets once per database. Keep the generated file private. Existing rehearsals already have it.

```sh
test -e .env.solid || (umask 077; printf 'PG_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 36)" >.env.solid)
docker compose --env-file .env.solid -f compose.solid.yml build
docker compose --env-file .env.solid -f compose.solid.yml up -d --wait postgres
```

Set SOURCE_API and SOURCE_PB in .env.solid to the local ingestion and PocketBase URLs reachable from the container network. Defaults use host.docker.internal on ports 3001 and 8090. A server bound exclusively to host loopback needs a private network connection to the containers. Confirm the addresses before enabling ingestion. Do not expose the database or admin ports publicly.

```sh
docker compose --env-file .env.solid -f compose.solid.yml run --rm sync bun migration/sync.ts
docker compose --env-file .env.solid -f compose.solid.yml run --rm sync bun migration/sync.ts backfill 2
docker compose --env-file .env.solid -f compose.solid.yml --profile ingest up -d
```

The sample imports two rolling days. Increase the day count for a complete import and repeat overlapping ranges after interruptions. The worker checks snapshots every minute and refreshes trends hourly. It can miss intermediate readings during downtime. Reconcile by gym and timestamp against PocketBase before cutover. The basic stack without the ingest profile can serve a frozen rehearsal copy.

Open http://localhost:4120. For street detail, mount an appropriate licensed XYZ PNG dataset using TILE_DIR and set LOCAL_TILES=true. Check its attribution requirements. The default is the bundled Natural Earth outline and approximate suburb labels. Optional legacy features also need PocketBase admin configuration, ADMIN_API_TOKEN and RESEND_API_KEY.

## Rehearse account transfer

Use a dedicated empty PostgreSQL database initialized with scripts/auth-postgres.sql and a consistent MySQL backup. Set SOURCE_MYSQL and TARGET_POSTGRES explicitly in the environment. Run `node scripts/import-auth.mjs` from web with the root dependencies installed. The importer uses a read-only source transaction, copies all four tables, verifies counts and rolls back on error or a nonempty target. Keep timestamps in UTC. Preserve the original Better Auth secret and origin for session continuity at cutover. Never give rehearsal accounts production secrets.

## Verify and cut over

1. Run `bun run typecheck`, `bun run lint`, `bun run test` and `bun run build` in web, then `node scripts/test-streaming.mjs`. Run `bun run typecheck` and `bun run test` in api.
2. In web/solid run `bun install --frozen-lockfile`, `bun run check`, `bun run build`, `bunx playwright install chromium` and `bun run smoke`. The smoke test expects Belmont and the loopback gateway. CHROMIUM_PATH can select an already installed browser.
3. Run `node scripts/test-solid-auth.mjs` in web against disposable staging only. It creates a random test user and checks signup, session handling, preferences and the signed-in directory.
4. Verify historical dates around Australian daylight saving changes, all admin and support actions, saved views, route transitions and visual parity on both screen sizes. Confirm the full history and every account migrated. Measure production builds with identical fixtures and hardware before claiming a speedup.
5. For production, terminate TLS on this server, set ORIGIN to the public HTTPS origin and SCHEME=https, then rebuild. Freeze old account writes, import the final backup into a fresh target and validate before enabling new writes. Switch only the local reverse proxy. To roll back, pause writes and reconcile any account changes before restoring the old upstream. Preserve both database volumes.
