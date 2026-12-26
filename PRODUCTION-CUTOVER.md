# Revo Tracker production cutover

## Plan

1. Record the running versions, mounts, routes, disk space and health of the tracker, MySQL, PocketBase and dev services. Keep production DNS, TLS and the scraper in place.
2. Stage a separate ARM64 release with the reviewed dev code, production URL, existing production integration settings, independent volumes, local map and private networks. Keep the gateway private during checks.
3. Take a consistent read-only production account snapshot and import all four Better Auth tables into fresh PostgreSQL. Preserve the production secret. Compare records and preferences. Import attendance history from PocketBase, start sync and check history, trends, freshness and coverage.
4. Run build, type, lint and regression checks. Exercise the staged hostname, map, charts, account sessions, favourites, admin access boundaries and support pages. Avoid outbound email and production admin mutations.
5. Confirm the old account source is quiescent. Switch only the production host route. Verify TLS, caching, the service worker, old and new navigation paths, account handling, map and history again. Keep dev isolated.
6. Keep backups and the previous stack. If checks fail, pause new writes and reconcile any new account changes before restoring the old route. Verify old authentication availability separately.

## Review 1 — data and identity

- MySQL was scaled to zero before this migration. Confirm the volume has no writers, then use a network-isolated copy-on-write snapshot. Leave the original volume and service unchanged. Check the production schema and import users, credentials, sessions and verification rows together. Compare values, roles, foreign keys and preferences before commit. Never promote the dev accounts or reuse dev secrets.
- The production PocketBase source is on OVH. The similarly named Oracle container belongs to another project. Read only the attendance columns in a consistent SQLite transaction. Check for duplicate keys and nulls. Compare row totals, dates and per-gym values. Reconcile recent readings after the bulk load.
- Preserve the existing scraper, PocketBase admin access, email and admin proxy configuration. PostgreSQL on Oracle handles the public reads and authentication. The existing upstream services remain dependencies.

## Review 2 — routing, capacity and recovery

- Three pairs of Cockburn readings share timestamps during the relocation on 1 November 2026. Preserve all six in an audit table. For the chart use the value matching the current gym capacity (245), retaining the original source. Verify every other keyed reading in both directions.
- Use a separate PostgreSQL volume, production-only environment files, private database network and a loopback staging port. Route the production host via the existing Traefik TLS resolver only after testing. All public, account and admin pages go to the Astro server. Preserve host and HTTPS on account requests. Keep the dev domain and its noindex header separate.
- With 7.4 GiB free, reuse the validated regional street coverage from dev and reserve space for PostgreSQL, backups and rollback. Keep all mounted release files separate from dev. Check disk after loading.
- Save encrypted-in-transit, access-restricted local backups before switching. Schedule automatic database backups and monitor storage. A rollback to the old site also requires restoring its stopped MySQL service for authentication. Disable new account writes and reconcile post-cutover changes first. Do not delete either source.

## Deployment record and recovery

The staged release uses the Astro web worktree and API migration at ee88091. The production bundles, gateway, raw environment files and operator scripts are in `/opt/revo-astro-prod` on oracle-vps. The Compose definition uses a persistent external volume named `revo-astro-production-pg`. Keep the database single-writer. Never start two PostgreSQL containers against that volume. The application bundles are built separately and mounted read-only. A Git push to the previous app does not update these bundles.

The production gateway listens locally on port 4121. Its unique alias on dokploy-network is `revo-production-edge`. The production route file belongs at `/etc/dokploy/traefik/dynamic/revo-astro-production.yml`. The new route handles both HTTPS and HTTP redirects. The old frontend was stopped on 17 December 2026 and its Docker labels are no longer needed. Do not change the dev router.

For rollback, first restrict account changes, capture a fresh database backup and reconcile registration, session, password, role and preference changes since the cutover with the intended rollback database. Start the previous app and its MySQL service only after reconciliation. Confirm they are healthy and the old Traefik routers are registered. Move only the production route file out of Traefik's dynamic directory. Verify sign-in, navigation, map and live readings. Keep PostgreSQL and its backups. The previous MySQL service was already stopped before migration, so reverting traffic alone cannot restore logins.

The backup script is installed via `/etc/cron.d/revo-astro-prod` at 02:37 server time. It verifies each archive and keeps seven days of local dumps plus the initial import snapshots. Protect the backups and raw environment files. Host loss requires a separate off-host backup. Monitor free space, snapshot timestamps and the sync worker. The worker polls every minute. Reconcile gaps after downtime using the sync service's backfill command for the affected days, avoiding the Cockburn duplicate interval unless deduplicated first.

## Rehearsal results

The isolated production import matched all 58 users, 58 credentials, 224 session records and zero pending verifications. One administrator and 24 preference arrays were present. A disposable account passed signup, sign-in, favourites, signed-in rendering and sign-out, then was removed. The first backup restored into a separate temporary database and matched all four counts.

The initial source contained 2,163,620 readings across 86 gym IDs, including the moved location. PostgreSQL stored 2,163,617 unique gym and timestamp pairs. The six original conflicting records are in tracker_reading_conflicts. Every key and non-conflicting value was checked against the bulk import. After the rolling reconciliation the first backup contained 2,163,703 readings and 84 trend records.

The staged service passed the 16-route smoke check, mobile and desktop navigation, maps, chart and font checks, WebKit WA map navigation, foreground service worker registration and an anonymous access check. The old Next.js static files were retained during the service worker v7 to v8 transition; the new app uses service worker v10 and no longer needs them.

## Blood backend

The production `data` service in `deploy/oracle/compose.yml` runs the `revo-native:prod` image built from the sibling `Revo-Tracker-API` repository. It replaces the Bun/Hono PostgreSQL container while keeping the same PostgreSQL schema, `data.env` configuration and `revo-prod-data` network alias. The old `/opt/revo-astro-prod/data` directory and `Dockerfile.bun` remain as the rollback path.

## Next.js retirement

The Astro/Solid app now handles auth, accounts, admin, updates, support and all pages. The production `deploy/oracle/compose.yml` and `deploy/oracle/Caddyfile` in this branch remove the `accounts` service and route every host path directly to the `web` service. The `accounts.env` file path remains mounted as the web service env file so existing production secrets stay in place. Rebuild the web bundle and update the mounted release on `oracle-vps` to finish the rollout; keep the previous bundle and database backups for rollback.

## Operations

The live Compose project is `revo-astro-prod` on oracle-vps. Manage it from `/opt/revo-astro-prod` using `docker compose -p revo-astro-prod -f compose.yml`. The original Dokploy dashboard entry controls the previous frontend. The new services are managed over SSH under Docker Compose, with ingress through Dokploy Traefik. Avoid starting another stack on the PostgreSQL volume. To adopt this stack into Dokploy, stop the Compose project first, preserve the external volume and use the same bind mounts, private subnets and unique gateway alias.

## Live verification — 16 December 2026 UTC

The production host passed the 16-route check after cutover. Sign-up, saved favourites, sign-in and sign-out worked on HTTPS and the synthetic test account was removed. Admin and account pages redirected unauthenticated requests to the production sign-in URL. Desktop and mobile Chromium, the WA map in mobile WebKit, v8 service worker activation, and the dev site's separate noindex header were verified. The production Caddyfile trusts the Traefik peer at 10.0.1.20 for client IP forwarding. Recheck that address when replacing Traefik so rate limits stay per client.
