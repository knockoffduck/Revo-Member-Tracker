// Cache static assets and stale-while-revalidate anonymous public pages.
// Signed-in navigations bypass the page cache; see Page.astro auth handling.
const VERSION = "v10";
const STATIC_CACHE = `revo-static-${VERSION}`;
const PAGE_CACHE = `revo-pages-${VERSION}`;

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Revo Tracker offline</title>
<style>
  html,body{height:100%;margin:0;background:#0A0A0A;color:#fafafa;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  .wrap{height:100%;display:flex;flex-direction:column;gap:.75rem;
    align-items:center;justify-content:center;text-align:center;padding:1.5rem}
  p{margin:0;font-size:.95rem;color:#a1a1aa;max-width:22rem;line-height:1.5}
  a{margin-top:.5rem;color:#fafafa;font-size:.9rem}
</style></head><body><div class="wrap">
<strong style="font-size:1.05rem">Revo Tracker is offline</strong>
<p>No connection right now. The last page you viewed will load once you are back online.</p>
<a href="/">Retry</a></div></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // Precache the shell so the very next cold open has something to paint.
      // Key by absolute URL string: the Cache API rejects put() for requests in
      // "navigate" mode, and a string key is always stored as a plain GET.
      const cache = await caches.open(PAGE_CACHE);
      await Promise.allSettled(
        ["/manifest.json"].map(async (path) => {
          const res = await fetch(path, { credentials: "same-origin" });
          if (res.ok) await cache.put(new URL(path, self.location.origin).href, res);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("revo-") && !keep.has(k)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

let signedIn = false;

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (event.data?.type === "AUTH_STATE") {
    signedIn = Boolean(event.data.value);
    if (signedIn) event.waitUntil?.(caches.delete(PAGE_CACHE));
  }
});

function isCacheable(res) {
  return res && res.ok && res.type !== "opaque" && !res.redirected;
}

async function cacheFirst(event, request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const res = await fetch(request);
    if (isCacheable(res)) event.waitUntil(cache.put(request, res.clone()).catch(() => {}));
    return res;
  } catch {
    const fallback = await cache.match(request, { ignoreSearch: true });
    return fallback || new Response("", { status: 504, statusText: "Offline" });
  }
}

const PAGE_PATHS = new Set([
  "/",
  "/gyms",
  "/updates",
  "/about",
  "/how-to-use",
  "/support",
]);

function isCacheablePage(pathname) {
  return PAGE_PATHS.has(pathname) || /^\/gyms\/[^/]+$/.test(pathname);
}

function isCacheableHtml(res) {
  if (!isCacheable(res)) return false;
  const type = (res.headers.get("content-type") || "").toLowerCase();
  if (!type.includes("text/html")) return false;
  if (res.headers.has("set-cookie")) return false;
  if (res.headers.get("x-revo-auth") === "1") return false;
  return true;
}

// Account state can change between navigations, even on the same device.
// Anonymous public pages use stale-while-revalidate: cached HTML paints
// immediately while a background fetch refreshes the entry for the next visit.
async function navigation(event, request) {
  const url = new URL(request.url);
  const canCache =
    !signedIn && url.search === "" && isCacheablePage(url.pathname);
  const cache = canCache ? await caches.open(PAGE_CACHE) : null;
  const cached = cache ? await cache.match(request) : undefined;

  const network = fetch(request).then(async (res) => {
    if (res.headers.get("x-revo-auth") === "1") {
      await caches.delete(PAGE_CACHE);
    } else if (cache && isCacheableHtml(res)) {
      await cache.put(request, res.clone()).catch(() => {});
    }
    return res;
  });

  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  try {
    return await network;
  } catch {
    return new Response(OFFLINE_HTML, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept dynamic/auth/RSC traffic.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    // Search results and form outcomes must never replace the default page.
    ((url.pathname === "/gyms" || url.pathname === "/support") && url.search !== "")
  ) {
    return;
  }

  if (
    url.pathname.startsWith("/_astro/") ||
    url.pathname.startsWith("/favicons/") ||
    url.pathname.startsWith("/splash/") ||
    /\.(?:png|jpg|jpeg|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(event, request, STATIC_CACHE));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(navigation(event, request));
  }
});
