# Revo Tracker design directions

Four static design directions for the Revo Member Tracker app. Nothing here is
wired to a database or an API: every screen renders from one frozen snapshot, so
the only thing that differs between the four folders is the design.

## Viewing

Open `index.html` in a browser (double-click works, no server or build step).
The hub links to each direction; inside a direction the top bar lets you:

- switch direction without losing the current screen
- switch screen (Home, Gyms, Gym detail, Account, Admin)
- flip between Desktop and Mobile (this changes the canvas width, so the
  direction's own breakpoints respond exactly as they would on a phone)
- open Notes for that direction's rationale, palette and type

`?bare=1` hides the chrome, `?vp=mobile` forces the phone frame, `?screen=detail`
opens a specific screen. The hub uses these for its previews.

## Layout

```
design-directions/
  index.html            hub: app analysis + the four directions
  README.md             this file
  shared/
    data.js             frozen snapshot (generated, do not hand-edit)
    board.css           neutral presentation chrome (direction switcher, frame)
    board.js            chrome controller + shared helpers
    charts.js           SVG chart helpers (line/area, bars, spark, ring, heat)
    icons.js            lucide icon set extracted from the app's own dependency
  01-signal/            index.html + styles.css + app.js
  02-editorial/
  03-radar/
  04-tempo/
  scripts/build-data.py regenerates shared/data.js from live data
```

## Rules every direction follows

- Plain HTML, CSS and classic scripts. No modules, no build step, no framework,
  so it runs from `file://`.
- All CSS is scoped under the direction's own root class (for example
  `.dir-signal`). Nothing styles `body`, `html` or bare elements, and no `vh`
  units, because the canvas is a container, not a viewport.
- Responsive rules use `@container (max-width: ...)` against the canvas, never
  `@media`, so the Desktop/Mobile toggle is truthful.
- The only network request allowed is Google Fonts, with a sane fallback stack.
- Charts come from `shared/charts.js`; colours are passed in per direction.
- No interaction is required to read a screen: everything is visible without
  hovering, and nothing depends on JavaScript state that a static viewer cannot
  reach. Interactive affordances are drawn in their resting state.

## Data contract (`window.REVO_DATA`)

Frozen at the capture time in `meta.capturedAt`. Values are real readings from
the app's own public data, with synthetic user, admin and log fixtures.

### `meta`

| Field | Meaning |
| --- | --- |
| `capturedAt`, `day`, `now`, `nowLabel` | capture timestamp, "Fri 4 Dec", "12:48 pm", "12:48 PM" |
| `ageMinutes`, `stale` | freshness of the newest reading (`stale` is false) |
| `totalGyms`, `totalSnapshot`, `states` | 86 gyms tracked, 86 in the snapshot, `["NSW","SA","VIC","WA"]` |
| `perth` | `{lat, lng}` of the member's home gym, for map centring |
| `source` | human-readable provenance string |

### `gyms[]` (17: 14 near Perth, 3 interstate)

| Field | Meaning |
| --- | --- |
| `id`, `name`, `state`, `postcode`, `address` | identity |
| `areaSize` (m²), `racks`, `capacity` | facilities; `capacity` is derived so `count / capacity` matches `percentage` |
| `tz` | gym timezone, e.g. `Australia/Perth` |
| `lat`, `lng` | coordinates (postcode centroid when the gym has none) |
| `km` | km from the member's home gym, `null` for interstate gyms |
| `near` | true when within 50 km of home; use it to decide whether distance is meaningful |
| `kmFromFocus` | km from the gym shown on the detail screen |
| `count`, `percentage`, `perRack` | live reading; `perRack` is members per squat rack |
| `updated` | clock time of the reading, e.g. `12:48 PM` |
| `spark` | 13 hourly averages for today, `00:00` to `12:00`, `null` where nothing was recorded |

### `focus` (the gym on the detail screen: Balcatta)

Everything from `gyms[]` plus:

| Field | Meaning |
| --- | --- |
| `series` | 96 quarter-hour slots: `{t:"06:15", label:"6:15am", c, a}`. `c` is today's reading (`null` after now), `a` is the typical count for this weekday |
| `hourlyAvg` | 24 hourly averages for the weekday, `null` where unknown |
| `peak` | `{count, time}` highest reading so far today |
| `dayAvg`, `coverage` | average of today's readings, percent of the day recorded |
| `nowAverage` | typical count for the current slot |
| `insight` | `below average` / `around average` / `above average` |
| `quietestSoFar` | `{count, time}` lowest reading since 5am |
| `bestNext` | `{time, average}` quietest typical slot in the next 8 hours |
| `bestDay` | `{time, average}` quietest typical slot of the whole day |

### `nearby[]`

Five gyms within 10 km of `focus` that are less crowded, quietest first. Same
shape as `gyms[]` plus `kmAway`.

### `announcements[]`

`{id, title, category, publishedAt, summary, body}` with `category` one of
`feature`, `fix`, `update`, `event`.

### `user`

`{name, email, handle, memberSince, favourites[], homePostcode, homeGym, state, signedIn}`.
`favourites` contains gym names that exist in `gyms[]`.

### `admin`

`{gyms[], diagnostics[], logs[], users[], reports[]}` for the admin screen:

- `gyms`: `{id, name, state, postcode, areaSize, racks, active}`
- `diagnostics`: `{label, path, status, ms, note}`
- `logs`: `{t, level, msg}` with `level` one of `info`, `warn`, `error`
- `users`: `{name, email, favourites, admin, joined}`
- `reports`: `{title, value, detail}`

## Shared helpers

### `window.RevoBoard` (`shared/board.js`)

| Call | Purpose |
| --- | --- |
| `RevoBoard.data` | the frozen snapshot |
| `RevoBoard.crowd(pct)` | `{key, label}` using the app's thresholds: under 30 Quiet, 30 to 70 Moderate, over 70 Busy |
| `RevoBoard.fmt.num/pct/km/rel` | number, percent, distance and relative-time formatting |
| `RevoBoard.icon(name, opts)` | inline SVG from the extracted lucide set; `opts` is `{size, stroke, cls, fill}` |
| `RevoBoard.esc(str)` | HTML escaping |
| `RevoBoard.onResize(cb)` | called with the canvas width, now and on every change |
| `RevoBoard.setScreen(name)` | switch screen programmatically |

Icon names live in `shared/icons.js` (`window.REVO_ICONS`); check a name exists
before using it.

### `window.RevoCharts` (`shared/charts.js`)

Every function returns an SVG string sized in real pixels.

| Call | Draws |
| --- | --- |
| `lineArea({w,h,series,colors,pad,...})` | today as area + line against the dashed weekday average, with a now marker |
| `bars({w,h,series,colors,showY,showAvg,colorBy,...})` | columns per slot, optional average overlay and per-bar colour function |
| `spark({w,h,values,color,fill})` | tiny trend line for list rows |
| `ring({size,pct,thickness,color,label,sublabel})` | radial gauge |
| `heat({w,h,cells,colors,labels})` | crowd-level strip across the day |
| `projector(bounds,w,h,pad)` | lat/lng to x/y with aspect correction, for maps |
| `niceScale(max)` | the app's round-number axis logic |

Use `RevoCharts.mount(el, function (width) { return svg; })` to render and
re-render on resize. The element must be a block or flex item with a real width
(a bare `<span>` reports zero and renders nothing). Fixed-size charts such as
sparklines can be called directly with an explicit `w`.

## Regenerating the data

```
python3 design-directions/scripts/build-data.py
```

It reads the app's public PocketBase collections and trend API once and rewrites
`shared/data.js`. Nothing else in this folder needs to change.
