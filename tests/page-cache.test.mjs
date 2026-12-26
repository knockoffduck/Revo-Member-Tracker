import { expect, test } from "bun:test";
import { gunzipSync, brotliDecompressSync } from "node:zlib";
import {
  createPageCache,
  isCacheableDataPath,
  isCacheableDataRequest,
  isCacheablePagePath,
  isCacheablePageRequest,
  resolvePageCacheTtl,
} from "../src/lib/server/page-cache";

function html(body, init = {}) {
  return new Response(body, {
    status: 200,
    statusText: "OK",
    ...init,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      ...(init.headers || {}),
    },
  });
}

function fakeClock(start = 1_000_000) {
  let value = start;
  return {
    now: () => value,
    advance(ms) {
      value += ms;
    },
  };
}

test("env TTL resolution keeps the default and clamps sane bounds", () => {
  expect(resolvePageCacheTtl(undefined)).toBe(5_000);
  expect(resolvePageCacheTtl("")).toBe(5_000);
  expect(resolvePageCacheTtl("nope")).toBe(5_000);
  expect(resolvePageCacheTtl("0")).toBe(5_000);
  expect(resolvePageCacheTtl("-5")).toBe(5_000);
  expect(resolvePageCacheTtl("10")).toBe(1_000);
  expect(resolvePageCacheTtl("4200")).toBe(4_200);
  expect(resolvePageCacheTtl("60000")).toBe(60_000);
  expect(resolvePageCacheTtl("99999999")).toBe(60_000);
});

test("cached response expires after TTL", async () => {
  const clock = fakeClock();
  const cache = createPageCache({ ttlMs: 1_000, now: clock.now });
  let calls = 0;
  const load = async () => html(`<p>v${++calls}</p>`);

  expect(await (await cache.get("/", load)).text()).toBe("<p>v1</p>");
  clock.advance(999);
  expect(await (await cache.get("/", load)).text()).toBe("<p>v1</p>");
  expect(calls).toBe(1);

  clock.advance(1);
  expect(await (await cache.get("/", load)).text()).toBe("<p>v2</p>");
  expect(calls).toBe(2);
  expect(cache.size).toBe(1);
});

test("entries are evicted least-recently-used past maxEntries", async () => {
  const clock = fakeClock();
  const cache = createPageCache({ ttlMs: 60_000, maxEntries: 2, now: clock.now });
  const loads = { a: 0, b: 0, c: 0 };
  const loadFor = (key) => async () => {
    loads[key] += 1;
    return html(`<p>${key}</p>`);
  };

  await cache.get("a", loadFor("a"));
  await cache.get("b", loadFor("b"));
  await cache.get("a", loadFor("a")); // refresh a; b is now oldest
  await cache.get("c", loadFor("c")); // evicts b
  expect(cache.size).toBe(2);

  await cache.get("a", loadFor("a"));
  expect(loads.a).toBe(1);
  await cache.get("b", loadFor("b"));
  expect(loads.b).toBe(2); // evicted, reloaded; evicts c
  await cache.get("c", loadFor("c"));
  expect(loads.c).toBe(2);
});

test("concurrent misses share one single-flight load", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const load = async () => {
    calls += 1;
    await gate;
    return html("<p>shared</p>");
  };

  const pending = [
    cache.get("/gyms", load),
    cache.get("/gyms", load),
    cache.get("/gyms", load),
  ];
  expect(calls).toBe(1);
  release();
  const responses = await Promise.all(pending);
  expect(calls).toBe(1);
  expect(await Promise.all(responses.map((response) => response.text()))).toEqual([
    "<p>shared</p>",
    "<p>shared</p>",
    "<p>shared</p>",
  ]);

  // A later request hits the stored response.
  const hit = await cache.get("/gyms", load);
  expect(await hit.text()).toBe("<p>shared</p>");
  expect(calls).toBe(1);

  // Distinct keys do not share loads.
  let otherCalls = 0;
  await Promise.all([
    cache.get("/gyms?view=all", async () => {
      otherCalls += 1;
      return html("<p>all</p>");
    }),
    cache.get("/gyms?view=b", async () => {
      otherCalls += 1;
      return html("<p>b</p>");
    }),
  ]);
  expect(otherCalls).toBe(2);
});

test("failed loads are not cached and retry on the next request", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });
  let calls = 0;

  await expect(
    cache.get("/gyms", async () => {
      calls += 1;
      throw new Error("upstream down");
    }),
  ).rejects.toThrow("upstream down");
  expect(cache.size).toBe(0);

  const response = await cache.get("/gyms", async () => {
    calls += 1;
    return html("<p>recovered</p>");
  });
  expect(await response.text()).toBe("<p>recovered</p>");
  expect(calls).toBe(2);
});

test("concurrent failures share the rejection and stay uncached", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });
  let calls = 0;
  const failing = async () => {
    calls += 1;
    await Promise.resolve();
    throw new Error("boom");
  };

  const results = await Promise.allSettled([
    cache.get("/gyms", failing),
    cache.get("/gyms", failing),
  ]);
  expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);
  expect(calls).toBe(1);
  expect(cache.size).toBe(0);

  const ok = await cache.get("/gyms", async () => {
    calls += 1;
    return html("<p>ok</p>");
  });
  expect(await ok.text()).toBe("<p>ok</p>");
  expect(calls).toBe(2);
});

test("clear drops stored and in-flight results", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });
  let calls = 0;
  const load = async () => html(`<p>v${++calls}</p>`);

  await cache.get("/gyms", load);
  expect(cache.size).toBe(1);
  cache.clear();
  expect(cache.size).toBe(0);
  expect(await (await cache.get("/gyms", load)).text()).toBe("<p>v2</p>");
  expect(calls).toBe(2);

  // A load that started before clear must not repopulate the cache.
  cache.clear();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const stale = cache.get("/gyms", async () => {
    calls += 1;
    await gate;
    return html(`<p>stale${calls}</p>`);
  });
  cache.clear();
  release();
  await stale;
  expect(cache.size).toBe(0);
  expect(await (await cache.get("/gyms", load)).text()).toBe("<p>v4</p>");
  expect(calls).toBe(4);
});

test("oversized responses are returned but not stored", async () => {
  const cache = createPageCache({ ttlMs: 60_000, maxBodyBytes: 16 });
  let calls = 0;
  const big = `<p>${"x".repeat(40)}</p>`;
  const load = async () => {
    calls += 1;
    return html(big, { statusText: "Created-ish" });
  };

  const first = await cache.get("/gyms", load);
  expect(first.status).toBe(200);
  expect(first.headers.get("cache-control")).toBe("private, no-store");
  expect(await first.text()).toBe(big);
  expect(cache.size).toBe(0);

  const second = await cache.get("/gyms", load);
  expect(await second.text()).toBe(big);
  expect(calls).toBe(2);
});

test("responses at or below the body limit are cached", async () => {
  const cache = createPageCache({ ttlMs: 60_000, maxBodyBytes: 12 });
  let calls = 0;
  const body = "<p>12345</p>"; // 12 bytes
  const load = async () => {
    calls += 1;
    return html(body);
  };
  await cache.get("/gyms", load);
  await cache.get("/gyms", load);
  expect(calls).toBe(1);
  expect(cache.size).toBe(1);
});

test("only non-empty HTML 200 responses without set-cookie are stored", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });

  const cases = [
    {
      name: "404",
      make: () => html("<p>not found</p>", { status: 404 }),
      check: (response) => {
        expect(response.status).toBe(404);
      },
    },
    {
      name: "302",
      make: () =>
        html("<p>moved</p>", {
          status: 302,
          headers: { location: "/gyms/Belmont" },
        }),
      check: (response) => {
        expect(response.status).toBe(302);
        expect(response.headers.get("location")).toBe("/gyms/Belmont");
      },
    },
    {
      name: "500",
      make: () => html("<p>error</p>", { status: 500 }),
      check: (response) => {
        expect(response.status).toBe(500);
      },
    },
    {
      name: "non-html",
      make: () =>
        new Response("ok", { status: 200, headers: { "content-type": "application/json" } }),
      check: (response) => {
        expect(response.headers.get("content-type")).toBe("application/json");
      },
    },
    {
      name: "empty body",
      make: () => html(""),
      check: (response) => {
        expect(response.status).toBe(200);
      },
    },
    {
      name: "set-cookie",
      make: () =>
        html("<p>cookie</p>", { headers: { "set-cookie": "sid=1; Path=/" } }),
      check: (response) => {
        expect(response.headers.get("set-cookie")).toBe("sid=1; Path=/");
      },
    },
  ];

  for (const item of cases) {
    cache.clear();
    let calls = 0;
    const load = async () => {
      calls += 1;
      return item.make();
    };
    const first = await cache.get("/gyms", load);
    item.check(first);
    await first.arrayBuffer();
    expect(cache.size).toBe(0);

    const second = await cache.get("/gyms", load);
    item.check(second);
    await second.arrayBuffer();
    expect(calls).toBe(2);
  }
});

test("stored responses keep status, headers and independent bodies", async () => {
  const cache = createPageCache({ ttlMs: 60_000 });
  let calls = 0;
  const load = async () => {
    calls += 1;
    return html("<p>hello</p>", {
      status: 200,
      statusText: "OK",
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "private, no-store",
        "x-custom": "kept",
        "content-length": "12",
      },
    });
  };

  const first = await cache.get("/gyms/Belmont", load);
  const second = await cache.get("/gyms/Belmont", load);
  expect(calls).toBe(1);
  expect(first).not.toBe(second);
  expect(first.status).toBe(200);
  expect(first.statusText).toBe("OK");
  expect(first.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(first.headers.get("cache-control")).toBe("private, no-store");
  expect(first.headers.get("x-custom")).toBe("kept");

  // Consuming one response body must not affect another.
  expect(await first.text()).toBe("<p>hello</p>");
  expect(await second.text()).toBe("<p>hello</p>");
});

test("cacheable route and request policy covers public pages only", () => {
  for (const pathname of [
    "/",
    "/gyms",
    "/gyms/Belmont",
    "/gyms/Belmont%20North",
    "/updates",
    "/about",
    "/how-to-use",
    "/support",
  ]) {
    expect(isCacheablePagePath(pathname)).toBe(true);
  }
  for (const pathname of [
    "/admin",
    "/admin/gyms",
    "/account",
    "/account/gympreferences",
    "/auth/sign-in",
    "/updates/create",
    "/api/refresh",
    "/history/abc/2026-01-01",
    "/live.json",
    "/plans/Belmont",
    "/map/x",
    "/gyms/",
    "/gyms/Belmont/extra",
    "/gyms/Belmont/",
    "/assets/app.js",
    "/favicon.ico",
    "/does-not-exist",
  ]) {
    expect(isCacheablePagePath(pathname)).toBe(false);
  }

  const get = (path, init) =>
    new Request("http://127.0.0.1" + path, { method: "GET", ...init });
  expect(isCacheablePageRequest(get("/gyms"))).toBe(true);
  expect(isCacheablePageRequest(get("/gyms?view=all"))).toBe(true);
  expect(isCacheablePageRequest(get("/gyms", { method: "POST" }))).toBe(false);
  expect(isCacheablePageRequest(new Request("http://127.0.0.1/gyms", { method: "HEAD" }))).toBe(false);
  expect(
    isCacheablePageRequest(
      get("/gyms", { headers: { cookie: "better-auth.session_token=fake" } }),
    ),
  ).toBe(false);
  expect(
    isCacheablePageRequest(
      get("/gyms", {
        headers: {
          cookie: "theme=dark; __Secure-better-auth.session_token=fake",
        },
      }),
    ),
  ).toBe(false);
  expect(
    isCacheablePageRequest(
      get("/gyms", { headers: { cookie: "other_better-auth.session_token=fake" } }),
    ),
  ).toBe(true);
  expect(
    isCacheablePageRequest(
      get("/auth/sign-in", { headers: { cookie: "better-auth.session_token=fake" } }),
    ),
  ).toBe(false);
});

test("default bounds cap entries at 64 and bodies at 384 KiB", async () => {
  const clock = fakeClock();
  const cache = createPageCache({ ttlMs: 60_000, now: clock.now });
  const load = async () => html("<p>x</p>");
  for (let i = 0; i < 64; i++) await cache.get(`/k${i}`, load);
  expect(cache.size).toBe(64);
  await cache.get("/k64", load);
  expect(cache.size).toBe(64);
  let reloaded = 0;
  await cache.get("/k0", async () => {
    reloaded += 1;
    return html("<p>x</p>");
  });
  expect(reloaded).toBe(1);

  const exact = 384 * 1024;
  const atLimit = "<p>" + "x".repeat(exact - 7) + "</p>";
  const exactCache = createPageCache({ ttlMs: 60_000, now: clock.now });
  let exactCalls = 0;
  const exactLoad = async () => {
    exactCalls += 1;
    return html(atLimit);
  };
  await exactCache.get("/big", exactLoad);
  await exactCache.get("/big", exactLoad);
  expect(exactCalls).toBe(1);
  expect(exactCache.size).toBe(1);

  const overLimit = "<p>" + "x".repeat(exact - 6) + "</p>";
  const overCache = createPageCache({ ttlMs: 60_000, now: clock.now });
  let overCalls = 0;
  const overLoad = async () => {
    overCalls += 1;
    return html(overLimit);
  };
  expect(await (await overCache.get("/big", overLoad)).text()).toBe(overLimit);
  await overCache.get("/big", overLoad);
  expect(overCalls).toBe(2);
  expect(overCache.size).toBe(0);
});


test("data response cache stores JSON/XML with compressed variants", async () => {
  const clock = fakeClock();
  const cache = createPageCache({
    ttlMs: 60_000,
    now: clock.now,
    cacheableTypes: ["application/json", "application/xml"],
  });
  let calls = 0;
  const load = async () => {
    calls += 1;
    return new Response(JSON.stringify({ ok: true, n: calls, pad: "x".repeat(2048) }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "public, max-age=60",
      },
    });
  };
  const gzipRes = await cache.get("/live.json", load, "gzip");
  expect(gzipRes.headers.get("content-encoding")).toBe("gzip");
  const text = gunzipSync(Buffer.from(await gzipRes.arrayBuffer())).toString();
  expect(JSON.parse(text).n).toBe(1);
  const cached = await cache.get("/live.json", load, "br");
  expect(cached.headers.get("content-encoding")).toBe("br");
  const brText = brotliDecompressSync(
    Buffer.from(await cached.arrayBuffer()),
  ).toString();
  expect(JSON.parse(brText).n).toBe(1);
  expect(calls).toBe(1);
  expect(cache.size).toBe(1);

  const xml = await cache.get(
    "/sitemap.xml",
    async () =>
      new Response("<urlset></urlset>", {
        status: 200,
        headers: { "content-type": "application/xml; charset=utf-8" },
      }),
  );
  expect(await xml.text()).toBe("<urlset></urlset>");
});

test("public data cache policy covers only public read endpoints", () => {
  for (const pathname of [
    "/live.json",
    "/history/abc/2026-01-01",
    "/api/db/gyminfo",
    "/api/db/gym-history",
    "/sitemap.xml",
  ]) {
    expect(isCacheableDataPath(pathname)).toBe(true);
  }
  for (const pathname of [
    "/",
    "/gyms",
    "/api/refresh",
    "/api/account/gym-preferences",
    "/api/auth/session",
    "/api/admin/proxy",
    "/history/abc/not-a-date",
    "/history/abc/2026-01-01/extra",
    "/map/1/2/3.pbf",
    "/plans/Belmont",
    "/live.json/extra",
  ]) {
    expect(isCacheableDataPath(pathname)).toBe(false);
  }
  const get = (path, init) =>
    new Request("http://127.0.0.1" + path, { method: "GET", ...init });
  expect(isCacheableDataRequest(get("/live.json"))).toBe(true);
  expect(isCacheableDataRequest(get("/live.json", { method: "POST" }))).toBe(false);
  expect(
    isCacheableDataRequest(
      get("/live.json", { headers: { cookie: "better-auth.session_token=fake" } }),
    ),
  ).toBe(false);
  expect(
    isCacheableDataRequest(
      get("/live.json", { headers: { cookie: "theme=dark" } }),
    ),
  ).toBe(true);
});
