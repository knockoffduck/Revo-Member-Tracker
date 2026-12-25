// Cache static assets only. Always request fresh navigation HTML because
// the same browser can switch between signed-in users.
const VERSION = "v10";
const STATIC_CACHE = `revo-static-${VERSION}`;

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
<p>No connection right now. Check your connection and try again.</p>
<a href="/">Retry</a></div></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("revo-") && !keep.has(k)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

function isCacheable(res) {
  if (!res || !res.ok || res.type === "opaque" || res.redirected) return false;
  const cacheControl = res.headers.get("cache-control") ?? "";
  return !/(?:^|,)\s*(?:private|no-store)\b/i.test(cacheControl);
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

// Account state can change between navigations, even on the same device.
async function navigation(request) {
  try {
    return await fetch(request);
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

  // Never intercept dynamic/auth traffic or raster map tiles that may change.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/tiles/") ||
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
    event.respondWith(navigation(request));
  }
});
