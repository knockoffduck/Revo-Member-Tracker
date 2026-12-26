# Revo Fitness Gym Member Tracker

Hosted at [revotracker.dvcklab.com](https://revotracker.dvcklab.com).

An **Astro 6 + SolidJS** application for tracking live gym occupancy and historical membership data for Revo Fitness. Users can compare gyms across Australia, read live counts and typical weekly patterns, and sync favourite gyms across devices.

## Key Features

- **Live Tracking**: Fetches and displays live member counts and gym capacity.
- **Smart Ranking**: Orders gyms by occupancy density (least crowded first).
- **Historical Data**: Stores readings for trend analysis, historical occupancy and a week planner.
- **User Accounts**: Better Auth email/password accounts backed by PostgreSQL, with synced gym preferences.
- **Admin Dashboard**: Diagnostics, logs, reports, gym management and user management.
- **Updates and Support**: Published announcements with Markdown rendering and a Resend-backed support form.
- **Responsive Design**: Mobile-first UI with dark mode and a local vector street map.
- **Type Safety**: End-to-end TypeScript with PostgreSQL-backed data services.

## Tech Stack

- **Framework**: [Astro 6](https://astro.build/) with [SolidJS](https://www.solidjs.com/) islands
- **Runtime**: [Bun](https://bun.sh/) 1.4.4 and Node.js 24
- **Database**: [PostgreSQL](https://www.postgresql.org/) (gyms, readings, trends, announcements and Better Auth accounts)
- **Data service**: Bun/Hono in [`../api`](../api) scrapes Revo and serves the tracker API
- **Authentication**: [Better Auth](https://www.better-auth.com/) with Drizzle ORM
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) 4
- **Icons**: [Lucide Solid](https://lucide.dev/)

## Project Structure

```
├── src/
│   ├── components/       # Solid islands and UI helpers
│   ├── db/               # Drizzle auth schema and PostgreSQL pool
│   ├── layouts/          # Page and admin layouts
│   ├── lib/              # Data, auth, session, security and cache helpers
│   ├── pages/            # Astro pages and API endpoints
│   ├── middleware.ts     # Security headers, bot filter, HTTPS and admin guard
│   └── style.css         # Tailwind entry and design tokens
├── public/               # Static assets, service worker, icons and splash screens
├── scripts/              # Import, seed, benchmark and smoke scripts
├── tests/                # Bun tests and Playwright smoke test
├── deploy/oracle/        # Production Compose, Caddy and Traefik files
├── compose.solid.yml     # Local Docker Compose stack
└── Caddyfile             # Local gateway
```

## Getting Started

### Prerequisites

- Bun 1.4.4 and Node.js 24
- PostgreSQL 18 (provided by the Compose stack)
- The sibling data service at `../api`

### Installation

```bash
bun install
cp .env.example .env
```

Set the values in `.env`:

```env
DATABASE_URL="postgresql://revo:password@localhost:5432/revo"
BETTER_AUTH_SECRET="generate-a-long-random-secret"
BETTER_AUTH_URL="http://localhost:4321"
PUBLIC_BASE_URL="http://localhost:4321"
DATA_API="http://localhost:3001"
ADMIN_API_URLS="http://localhost:3001"
ADMIN_API_TOKEN=""
RESEND_API_KEY=""
```

### Running Locally

```bash
bun run dev        # http://localhost:4321
bun run dev:bg     # background dev server; exits once ready (pair with dev:stop)
bun run typecheck  # astro check
bun run test       # bun test tests
bun run build      # Astro standalone build
bun run start      # node dist/server/entry.mjs
```

The full stack with PostgreSQL, the data service and the Caddy gateway:

```bash
cp .env.solid.example .env.solid
bun run fetch:streets
docker compose --env-file .env.solid -f compose.solid.yml -f compose.streets.yml up -d --build
```

The gateway then listens on `http://localhost:4120`.

## Database Schema

Everything lives in PostgreSQL 18:

- `tracker_gym`: gym metadata (size, address, timezone, squat racks, etc.).
- `tracker_reading`: five-minute occupancy readings.
- `tracker_snapshot`: latest snapshot payload and derived rolling hours.
- `tracker_trends`: seven-day, 96-slot popular-times schedules.
- `tracker_announcement`: published site updates.
- `tracker_state`: cached directory data, scrape history and audit reports.
- `user`, `session`, `account`, `verification`: Better Auth tables. The `user` table also carries `gym_preferences` and an `is_admin` flag.

Schema SQL lives in [`../Revo-Tracker-API/migration/schema.sql`](../Revo-Tracker-API/migration/schema.sql) and [`scripts/auth-postgres.sql`](scripts/auth-postgres.sql).

## API Endpoints

- `ANY /api/auth/[...all]` — Better Auth session, sign-out and delete-user handler; direct email/password auth routes are blocked in favour of the account endpoints.
- `POST /api/account/sign-in`, `POST /api/account/sign-up` — validated and rate-limited auth endpoints used by the forms.
- `POST /api/account/email`, `POST /api/account/password` — account updates.
- `GET|POST /api/account/gym-preferences` — read/update the signed-in user's gym preferences.
- `GET /api/db/gyminfo` — all gym metadata from PostgreSQL.
- `GET /api/db/gym-history` — historical day stats or chart readings for a gym and date.
- `GET|POST|PATCH|DELETE /api/admin/proxy` — admin-only reverse proxy to the allowlisted stats API.
- `POST|PATCH|DELETE /api/admin/gyms` — admin gym CRUD.
- `POST /api/updates` — admin announcement creation.
- `POST /api/support` — Resend-backed support form.
- `POST /api/refresh` — clears in-process history caches (unauthenticated, rate-limited by a two-second cooldown).
- `GET /sitemap.xml`, `GET /robots.txt`, `GET /opengraph-image.png`.

Historical data and live snapshots are fetched from the consolidated data service (`DATA_API`, normally `http://data:4111`).
