# Revo Fitness Gym Member Tracker

Currently hosted on [revotracker.dvcklab.com](https://revotracker.dvcklab.com)

A modern **Next.js 16** application designed to track live gym occupancy and historical membership data for Revo Fitness. Users can view the least crowded gyms based on member-to-area ratios and analyze trends to optimize their workout schedule.

## Key Features

-   **Live Tracking**: Fetches and displays live member counts and gym capacity.
-   **Smart Ranking**: Displays gyms based on occupancy density (least crowded first).
-   **Historical Data**: Stores data for trend analysis and historical occupancy viewing.
-   **User Accounts**: 
    -   Secure authentication via **Better Auth** (email/password, backed by MySQL).
    -   Customizable gym preferences and favorite gyms.
-   **Responsive Design**: Mobile-first UI with a polished dark mode toggle.
-   **Type Safety**: Full end-to-end TypeScript with PostgreSQL-backed data services.

## Tech Stack

-   **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
-   **Runtime**: [Bun](https://bun.sh/)
-   **Database**: [PostgreSQL](https://www.postgresql.org/) (gyms, readings, trends, announcements and Better Auth accounts)
-   **Data service**: Bun/Hono in [`../api`](../api) scrapes Revo and serves the tracker API
-   **Authentication**: [Better Auth](https://www.better-auth.com/) with Drizzle ORM
-   **Styling**: [Tailwind CSS](https://tailwindcss.com/)
-   **UI Components**: [shadcn/ui](https://ui.shadcn.com/) (Radix Primitives)
-   **Icons**: [Lucide React](https://lucide.dev/)

## Project Structure

```
├── app/                  # Next.js App Router directory
│   ├── components/       # App-specific components (e.g., Header)
│   ├── db/               # PostgreSQL / Drizzle auth configuration
│   ├── layout.tsx        # Root layout with providers
│   └── globals.css       # Global styles and Tailwind directives
├── components/           # Shared UI components (shadcn/ui)
│   └── ui/               # Primitives (buttons, inputs, etc.)
├── lib/                  # Utility functions and PostgreSQL tracker helpers
├── public/               # Static assets
└── ...config files       # Configs for Tailwind, Next.js, Bun, etc.
```

## Design System

The project follows a custom design system detailed in the [Design Guide](design-guide.md).
-   **Typography**: Inter (via `next/font/google`).
-   **Colors**: Semantic HSL tokens for seamless Light/Dark mode transitions.
-   **Radius**: Standard `0.5rem` (8px) for consistent UI elements.

## Getting Started

### Prerequisites
- [Bun](https://bun.sh/) 1.4.5 and Node.js 26
- PostgreSQL 18 (running via the revo-solid Compose stack)

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/your-username/revo-member-tracker.git
   cd revo-member-tracker
   ```

2. **Install dependencies**:
   ```bash
   bun install
   ```

3. **Set up environment variables**:
   Create a `.env` file in the root directory:
   ```env
   # PostgreSQL (tracker data and Better Auth accounts)
   DATABASE_URL="postgresql://revo:password@localhost:5432/revo"
   BETTER_AUTH_SECRET="generate-a-long-random-secret"
   BETTER_AUTH_URL="http://localhost:3000"
   NEXT_PUBLIC_BASE_URL="http://localhost:3000"
   NEXT_PUBLIC_ADMIN_API_URL="http://localhost:3001"
   ADMIN_API_TOKEN=""
   ADMIN_API_URLS="http://data:4111,https://revotrackerapi.dvcklab.com"
   ```

### Running the App

- **Development**:
  ```bash
  bun run dev
  ```
  The app will start at `http://localhost:3000`.

- **Production Build**:
  ```bash
  bun run build
  bun run start
  ```

## Database Schema

Everything lives in **PostgreSQL 18**:

-   `tracker_gym`: gym metadata (size, address, timezone, squat racks, etc.).
-   `tracker_reading`: five-minute occupancy readings.
-   `tracker_snapshot`: latest snapshot payload and derived rolling hours.
-   `tracker_trends`: seven-day, 96-slot popular-times schedules.
-   `tracker_announcement`: published site updates.
-   `tracker_state`: cached directory data, scrape history and audit reports.
-   `user`, `session`, `account`, `verification`: Better Auth tables. The `user`
    table also carries `gym_preferences` and an `isAdmin` flag.

## API Endpoints

The Next.js app exposes a small set of routes:

-   `GET /api/db/gyminfo` — returns all gym metadata from PostgreSQL.
-   `GET /api/account/gym-preferences` — returns the signed-in user's gym preferences.
-   `ANY /api/auth/[...all]` — Better Auth handler (sign up/in/out, session).
-   `GET|POST /api/admin/proxy` — admin-only reverse proxy to the external stats
    API. The upstream base URL must be in the `ADMIN_API_URLS` allowlist.

> Note: `/api/gyms/stats/update` and `/api/gyms/stats/latest` (referenced in the
> admin diagnostics UI) are **not** Next.js routes. They are paths on the
> external stats API, reached at runtime through `/api/admin/proxy?path=/gyms/stats/...`.
> Historical trend data is fetched from the consolidated data service (`TRACKER_API_URL`, normally `http://data:4111`).

## App Previews

<div align="center">
  <img src="https://github.com/user-attachments/assets/d8f9441f-7c61-47ce-87c9-242875bae910" width="200" alt="Home Screen">
  <img src="https://github.com/user-attachments/assets/b419ed44-47dc-4212-a7b0-d90d82895fff" width="200" alt="Gym List">
  <img src="https://github.com/user-attachments/assets/bc81f6ae-a9da-43ba-8cf8-e6ea57821e58" width="200" alt="Gym Details">
  <img src="https://github.com/user-attachments/assets/3e1e779d-a3ad-45cc-9f14-adf72bfe68af" width="200" alt="User Preferences">
</div>