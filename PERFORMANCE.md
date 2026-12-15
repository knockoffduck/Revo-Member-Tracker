# Local performance measurements

Production Next.js standalone builds on Node 26.12.1, 15 December 2026. The baseline included the existing uncommitted chart, loading and replay changes. Both builds used a local HTTP fixture with 83 gyms, a five-minute sample interval, one timezone (Perth), no trend slots and 35 ms of artificial latency per upstream request. The fixture returned a prepared snapshot for the new route. Snapshot construction in the API was tested separately.

| Response | First before / after (ms) | Warm median before / after (ms) | Decoded bytes before / after |
| --- | ---: | ---: | ---: |
| Belmont detail | 586 / 435 | 89 / 22 | 175,166 / 136,702 |
| Previous day for chart | 185 / 199 | 63 / 5 | 79,627 / 13,209 |
| Gym list | 69 / 41 | 16 / 16 | 229,483 / 229,483 |
| Home | 80 / 55 | 37 / 12 | 90,983 / 90,983 |

Each route had one first request followed by nine sequential warm requests. Times include reading the entire response on loopback. First requests share the running process, are sensitive to route initialization and varied between runs. The first history request took 14 ms longer in the final comparison. These measurements do not establish production LCP, INP or CDN performance. The original history format remains available without the chart query parameter.

## Repeat the route measurements

Use a local production build with a representative data source. Set PORT to the running local port. From the frontend directory run `node scripts/benchmark.mjs Belmont 2026-12-14`, substituting an existing gym and a completed date. Keep upstream fixtures, route order and machine load consistent when comparing revisions. The script measures the configured local server and does not reset its caches.

## Verification and rollout

- At 390 and 1280 pixels wide, Chromium screenshots of today, two past days, a return visit, reset and a future day matched except for the desktop clock. The two past days required two fetches across three visits. Search, anonymous favourites, gym navigation and replay controls passed at both widths.
- All 288 counts and plotted times matched the original history response. Conditional GET returned 304. Invalid, current and future dates returned 400. Separate checks covered an unavailable snapshot endpoint, missing trends and a partially published replay.
- Deploy the API and frontend together or API first. Use TRACKER_API_URL for the matching API when using a custom PocketBase. When the prepared snapshot is unavailable the frontend reads PocketBase directly. Public chart responses allow 60 seconds of shared HTTP caching. Server chart entries expire after 30 seconds for live days and five minutes for completed days. Repairs may take several minutes to appear.
- No CDN settings were changed. Signed-in sessions, admin operations, real upstream writes, trend-rich visual states and production traffic were outside the fixture. Next.js and Recharts remain in use. An Astro prototype and replacement chart renderer have not been verified.

## Gym chart follow-up

Compared the standalone build at d980df3 with the SVG implementation. Both used the same 83-gym local fixture and 35 ms upstream delay, this time with seven days of 96 trend slots. Chromium ran at 390 × 880 with 4× CPU throttling. We alternated builds, used a new browser context for every visit, disabled service workers and blocked external resources. We discarded the first visit to each build and took the median of five more visits per build.

| Measurement | d980df3 | SVG |
| --- | ---: | ---: |
| First response byte | 34 ms | 30 ms |
| First contentful paint | 284 ms | 268 ms |
| Activity curve inserted in DOM | 1,491 ms | 271 ms |
| Curve with nonzero width plus two animation frames | 1,523 ms | 723 ms |
| Longest main-thread task per visit | 266 ms | 196 ms |
| Decoded JavaScript bytes | 1,205,993 | 764,974 |

DOM insertion can precede paint. The two-frame check approximates when the chart has laid out, including time spent waiting for the main thread. It does not measure when the user sees the chart, which sits below the fold on this phone viewport. JavaScript bytes are decoded resource sizes collected 1.1 seconds after the frame check. The results do not represent network transfer sizes or real-user Web Vitals.

The curve, grid, legend and accessible readings now arrive in the initial HTML. D3 generates monotone paths and React handles keyboard, pointer and touch input. The weekly outlook is calculated on the server, and the client receives compact trend tuples. Live day rows still come from PocketBase on a cache miss.

Twelve full-page screenshots at 390 and 1280 pixels matched in dimensions. Excluding the live header, small chart rendering differences remained, with a maximum difference of 10 on a 0–255 colour channel. Tested today, two past dates, a repeat visit, reset and a future day. Hover, touch, keyboard controls, gym search, anonymous favourites, navigation and replay were exercised separately.
