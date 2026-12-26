# Design Guide — Revo Member Tracker

The UI is an Astro/Solid app using Tailwind CSS v4 with semantic HSL tokens.

## Typography

- Primary font: `DM Sans` (`/replay/dm-sans.woff2`), headings `Space Grotesk` (`/replay/space-grotesk.woff2`).
- Fonts are declared in `src/styles/replay.css` and preloaded in `src/layouts/Page.astro`.

## Colours

Design tokens live in `src/styles/tokens.css` and `src/style.css`. Light-mode overrides and the dark palette are defined in `src/style.css`. Use semantic Tailwind classes such as `bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `bg-primary`, `bg-destructive`, `border-border`, `ring-ring`.

Chart and crowd colours use `--chart-2`, `--chart-3` and `--chart-4`. Do not add raw hex colours in Solid components.

## Components

Shared primitives live in `src/components/ui.tsx`: `Button`, `Input`, `Textarea`, `Label`, `Badge` and `Switch`. Cards are in `src/components/Card.tsx`. Icons come from `lucide-solid`.

## Guidelines

1. Use Tailwind utilities for layout and spacing.
2. Use semantic tokens for colour so dark mode keeps contrast.
3. Reuse `src/components/ui.tsx` and `Card.tsx` instead of adding duplicate primitives.
4. Respect reduced motion: transitions are disabled globally under `prefers-reduced-motion`.
