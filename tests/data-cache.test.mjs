import { afterEach, beforeEach, expect, test } from "bun:test";

const data = await import("../src/lib/data");
const { snapshot, pins, detail, clearDataCaches } = data;
const { gymAccess } = await import("../src/lib/gym-hours");

const realFetch = globalThis.fetch;
const realWarn = console.warn;
let warnings = [];
const envKeys = [
  "SNAPSHOT_CACHE_TTL_MS",
  "SNAPSHOT_STALE_MS",
  "DETAIL_CACHE_TTL_MS",
  "DETAIL_STALE_MS",
];

beforeEach(() => {
  warnings = [];
  console.warn = (...args) => {
    warnings.push(args.join(" "));
  };
  clearDataCaches();
  for (const key of envKeys) delete process.env[key];
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
  clearDataCaches();
  for (const key of envKeys) delete process.env[key];
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function snapshotPayload(timestamp, count = 5, gymCount = 1) {
  const gyms = Array.from({ length: gymCount }, (_, i) => ({
    id: String(i + 1),
    name: i === 0 ? "Belmont" : `Gym ${i + 1}`,
    timezone: "Australia/Perth",
    address: "Test Street",
    postcode: 6105,
    state: "WA",
    area_size: 1000,
    Squat_Racks: 4,
    longitude: 115.83,
    latitude: -32.1,
  }));
  const records = gyms.map((g, i) => ({
    id: `row-${g.id}`,
    gym_id: g.id,
    count: count + (i === 0 ? 0 : 1),
    percentage: 12,
    ratio: 1,
  }));
  const hours = Object.fromEntries(gyms.map((g) => [g.id, [{ count: 8, percentage: 8 }]]));
  return { timestamp, gyms, records, hours };
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const counterJson = () =>
  json({ reachable: true, checkedAt: "2026-12-15T00:05:00Z" });
const isCounter = (url) => String(url).endsWith("/gyms/counter-status");

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("concurrent snapshot calls share one fetch and age freshness per call", async () => {
  process.env.SNAPSHOT_CACHE_TTL_MS = "200000";
  process.env.SNAPSHOT_STALE_MS = "600000";
  let calls = 0;
  const timestamp = "2026-12-15 00:00:00.000Z";
  globalThis.fetch = async (url) => {
    if (isCounter(url)) return counterJson();
    expect(String(url)).toEndWith("/snapshot");
    calls++;
    return json(snapshotPayload(timestamp, 5));
  };

  const results = await Promise.all(Array.from({ length: 20 }, () => snapshot()));
  expect(calls).toBe(1);
  expect(results.every((r) => r.data.length === 1 && r.data[0].count === 5)).toBe(true);
  const first = results[0];
  expect(first.timestamp).toBe(timestamp);
  expect(first.freshness.updatedAt).toBe(timestamp);
  expect(first.freshness.upstream).toEqual({
    reachable: true,
    checkedAt: "2026-12-15T00:05:00Z",
  });
  expect(first.freshness.stale).toBe(true);
  const expectedAge = Math.max(0, Math.floor((first.fetchedAt - Date.parse(timestamp)) / 60000));
  expect(first.freshness.ageMinutes).toBe(expectedAge);

  await sleep(20);
  const second = await snapshot();
  expect(calls).toBe(1);
  expect(second.fetchedAt).toBeGreaterThan(first.fetchedAt);
  expect(second.data).toBe(first.data);
});

test("expired snapshot serves stale immediately while one background refresh completes", async () => {
  process.env.SNAPSHOT_CACHE_TTL_MS = "300";
  process.env.SNAPSHOT_STALE_MS = "5000";
  let calls = 0;
  const next = deferred();
  globalThis.fetch = (url) => {
    if (isCounter(url)) return Promise.resolve(counterJson());
    calls++;
    if (calls === 1) return Promise.resolve(json(snapshotPayload("2026-12-15 00:00:00.000Z", 5)));
    return next.promise;
  };

  const before = await snapshot();
  expect(before.data[0].count).toBe(5);
  await sleep(340);

  const started = performance.now();
  const stale = await snapshot();
  expect(performance.now() - started).toBeLessThan(150);
  expect(stale.data[0].count).toBe(5);
  expect(calls).toBe(2);

  next.resolve(json(snapshotPayload("2026-12-15 00:05:00.000Z", 9)));
  await sleep(10);
  const fresh = await snapshot();
  expect(fresh.data[0].count).toBe(9);
  expect(fresh.timestamp).toBe("2026-12-15 00:05:00.000Z");
  expect(calls).toBe(2);
});

test("failed refresh serves stale within the stale window, fails fast after it, and recovers after backoff", async () => {
  process.env.SNAPSHOT_CACHE_TTL_MS = "300";
  process.env.SNAPSHOT_STALE_MS = "600";
  let calls = 0;
  let failing = false;
  const okPayload = snapshotPayload("2026-12-15 00:00:00.000Z", 7);
  const recoveredPayload = snapshotPayload("2026-12-15 00:10:00.000Z", 11);
  globalThis.fetch = async (url) => {
    if (isCounter(url)) return counterJson();
    calls++;
    if (!failing) return json(calls === 1 ? okPayload : recoveredPayload);
    return json({ error: "down" }, 503);
  };

  const t0 = performance.now();
  const first = await snapshot();
  expect(first.data[0].count).toBe(7);

  await sleep(350);
  failing = true;
  const stale = await snapshot();
  expect(stale.data[0].count).toBe(7);
  expect(calls).toBe(2);
  await sleep(20);
  expect(warnings.some((w) => w.includes("snapshot") && w.includes("cached data"))).toBe(true);

  // Backoff suppresses another upstream attempt while stale is served.
  const stillStale = await snapshot();
  expect(stillStale.data[0].count).toBe(7);
  expect(calls).toBe(2);

  // Past the 600ms stale window from last success: no more stale, but the
  // recent failure fails fast instead of waiting on the 6s upstream timeout.
  const remaining = 680 - (performance.now() - t0);
  if (remaining > 0) await sleep(remaining);
  const failStarted = performance.now();
  await expect(snapshot()).rejects.toMatchObject({ status: 503 });
  expect(performance.now() - failStarted).toBeLessThan(200);
  expect(calls).toBe(2);

  // After backoff elapses, the next request retries and recovers.
  const waitForRetry = 1450 - (performance.now() - t0);
  if (waitForRetry > 0) await sleep(waitForRetry);
  failing = false;
  const recovered = await snapshot();
  expect(recovered.data[0].count).toBe(11);
  expect(calls).toBe(3);
  const cached = await snapshot();
  expect(cached.data[0].count).toBe(11);
  expect(calls).toBe(3);
});

test("parse and network failures fall back to stale, cold failures rethrow", async () => {
  process.env.SNAPSHOT_CACHE_TTL_MS = "300";
  process.env.SNAPSHOT_STALE_MS = "5000";
  let calls = 0;
  let mode = "ok";
  globalThis.fetch = async (url) => {
    if (isCounter(url)) return counterJson();
    calls++;
    if (mode === "invalid") return new Response("not json", { status: 200 });
    if (mode === "network") throw new Error("socket hang up");
    if (mode === "http") return json({ error: "down" }, 502);
    return json(snapshotPayload("2026-12-15 00:00:00.000Z", 4));
  };

  // Cold failure rethrows as before.
  mode = "http";
  await expect(snapshot()).rejects.toMatchObject({ status: 502 });
  expect(calls).toBe(1);

  mode = "ok";
  const warmed = await snapshot();
  expect(warmed.data[0].count).toBe(4);
  expect(calls).toBe(2);

  await sleep(340);
  mode = "invalid";
  const staleParse = await snapshot();
  expect(staleParse.data[0].count).toBe(4);
  await sleep(20);
  expect(calls).toBe(3);

  mode = "network";
  await sleep(1050);
  const staleNetwork = await snapshot();
  expect(staleNetwork.data[0].count).toBe(4);
  await sleep(20);
  expect(calls).toBe(4);
  expect(warnings.filter((w) => w.includes("snapshot") && w.includes("cached data")).length).toBeGreaterThanOrEqual(1);
});

test("clearDataCaches drops snapshot, pins, detail and stale state", async () => {
  process.env.SNAPSHOT_CACHE_TTL_MS = "300";
  process.env.SNAPSHOT_STALE_MS = "5000";
  let snapshotCalls = 0;
  let detailCalls = 0;
  let failing = false;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (isCounter(url)) return counterJson();
    if (target.endsWith("/snapshot")) {
      snapshotCalls++;
      if (failing) return json({ error: "down" }, 503);
      return json(snapshotPayload("2026-12-15 00:00:00.000Z", 5 + snapshotCalls));
    }
    detailCalls++;
    return json({ rows: [{ created: "2026-12-22T00:00:00Z", count: detailCalls }], trends: [] });
  };

  const s1 = await snapshot();
  const p1 = pins(s1);
  expect(p1[p1.length - 1].series.at(-1).count).toBe(6);
  const d1 = await detail("1", "2026-12-22");
  expect(d1.rows[0].count).toBe(1);

  clearDataCaches();
  const s2 = await snapshot();
  expect(snapshotCalls).toBe(2);
  expect(s2.data[0].count).toBe(7);
  const p2 = pins(s2);
  expect(p2[p2.length - 1].series.at(-1).count).toBe(7);
  // Old snapshot still produces its own pins, not the refreshed payload's.
  expect(pins(s1)).toEqual(p1);
  const d2 = await detail("1", "2026-12-22");
  expect(detailCalls).toBe(2);
  expect(d2.rows[0].count).toBe(2);

  // Clearing stale state means a failure no longer falls back.
  await sleep(340);
  failing = true;
  clearDataCaches();
  await expect(snapshot()).rejects.toMatchObject({ status: 503 });
});

test("pins cache follows snapshot refreshes and reuses Intl formatters", async () => {
  process.env.SNAPSHOT_CACHE_TTL_MS = "300";
  process.env.SNAPSHOT_STALE_MS = "5000";
  let calls = 0;
  globalThis.fetch = async (url) => {
    if (isCounter(url)) return counterJson();
    calls++;
    return json(snapshotPayload("2026-12-15 00:00:00.000Z", calls === 1 ? 5 : 9));
  };

  const s1 = await snapshot();
  const p1 = pins(s1);
  expect(p1.length).toBe(1);
  expect(p1[0].series.at(-1).count).toBe(5);
  expect(p1[0].date).toBe("15 Dec");
  expect(p1[0].time).toBe("8:00 am");
  expect(p1[0].zone).toBe("AWST");

  // Warm pass already built the Perth formatters.
  const RealDTF = Intl.DateTimeFormat;
  let constructed = 0;
  Intl.DateTimeFormat = new Proxy(RealDTF, {
    construct(target, args, newTarget) {
      constructed++;
      return Reflect.construct(target, args, newTarget);
    },
  });
  try {
    expect(pins(s1)).toEqual(p1);
    expect(constructed).toBe(0);

    await sleep(340);
    const s2 = await snapshot();
    await sleep(10);
    const fresh = await snapshot();
    expect(calls).toBe(2);
    expect(fresh.data[0].count).toBe(9);
    const p2 = pins(fresh);
    expect(p2[0].series.at(-1).count).toBe(9);
    expect(p2[0].series.length).toBe(p1[0].series.length);
    expect(constructed).toBe(0);
    expect(warnings).toEqual([]);

    // gymAccess reuses the same formatter cache.
    const gym = { gymName: "Chadstone", timezone: "Australia/Melbourne" };
    const now = Date.parse("2026-12-15T15:00:00Z");
    expect(gymAccess(gym, now)?.closed).toBe(true);
    const beforeAccess = constructed;
    expect(gymAccess(gym, now)?.closed).toBe(true);
    expect(constructed).toBe(beforeAccess);
  } finally {
    Intl.DateTimeFormat = RealDTF;
  }
});

test("detail caches single-flight results, expires, falls back to stale and rethrows past the window", async () => {
  process.env.DETAIL_CACHE_TTL_MS = "300";
  process.env.DETAIL_STALE_MS = "600";
  let calls = 0;
  let failing = false;
  let next = deferred();
  globalThis.fetch = async (url) => {
    expect(String(url)).toEndWith("/gyms/10245554/2026-12-22");
    calls++;
    if (calls === 1) return json({ rows: [{ created: "2026-12-22T00:00:00Z", count: 1 }], trends: [{ dayOfWeek: 1, slots: [] }] });
    if (failing) return json({ error: "down" }, 503);
    return next.promise;
  };

  const first = await Promise.all(Array.from({ length: 10 }, () => detail("10245554", "2026-12-22")));
  expect(calls).toBe(1);
  expect(first.every((r) => r.rows[0].count === 1 && r.trends.length === 1)).toBe(true);

  await sleep(350);
  const stale = await detail("10245554", "2026-12-22");
  expect(stale.rows[0].count).toBe(1);
  expect(calls).toBe(2);
  next.resolve(json({ rows: [{ created: "2026-12-22T00:00:00Z", count: 4 }], trends: [] }));
  await sleep(10);
  const refreshed = await detail("10245554", "2026-12-22");
  expect(refreshed.rows[0].count).toBe(4);
  expect(calls).toBe(2);

  await sleep(350);
  failing = true;
  const staleOnError = await detail("10245554", "2026-12-22");
  expect(staleOnError.rows[0].count).toBe(4);
  expect(calls).toBe(3);
  await sleep(20);
  expect(warnings.some((w) => w.includes("detail") && w.includes("cached data"))).toBe(true);

  // Past the stale window the failed refresh is thrown.
  await sleep(450);
  await expect(detail("10245554", "2026-12-22")).rejects.toMatchObject({ status: 503 });
});

test("detail evicts old keys beyond 256 entries and handles large payloads", async () => {
  process.env.DETAIL_CACHE_TTL_MS = "300000";
  process.env.SNAPSHOT_CACHE_TTL_MS = "300000";
  const counts = new Map();
  const largeRows = Array.from({ length: 500 }, (_, i) => ({
    created: `2026-12-22T00:${String(i % 60).padStart(2, "0")}:00Z`,
    count: i,
  }));
  const largeTrends = Array.from({ length: 20 }, (_, d) => ({
    dayOfWeek: d % 7,
    slots: Array.from({ length: 96 }, (_, s) => ({ time: "00:00", average: s, sampleCount: 3 })),
  }));
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (isCounter(url)) return counterJson();
    if (target.endsWith("/snapshot")) {
      counts.set("snapshot", (counts.get("snapshot") || 0) + 1);
      return json(snapshotPayload("2026-12-15 00:00:00.000Z", 5, 600));
    }
    const key = target.split("/").slice(-2).join("/");
    counts.set(key, (counts.get(key) || 0) + 1);
    return json({ rows: largeRows, trends: largeTrends });
  };

  const s = await snapshot();
  expect(s.data.length).toBe(600);
  expect((await snapshot()).data.length).toBe(600);
  expect(counts.get("snapshot")).toBe(1);

  for (let i = 0; i < 300; i++) {
    const result = await detail(String(i), "2026-12-22");
    expect(result.rows.length).toBe(500);
    expect(result.trends.length).toBe(20);
  }
  expect(counts.size).toBe(301);

  // Most recent key is still cached; the first key was evicted.
  await detail("299", "2026-12-22");
  expect(counts.get("299/2026-12-22")).toBe(1);
  await detail("0", "2026-12-22");
  expect(counts.get("0/2026-12-22")).toBe(2);
});

test("4xx refresh errors invalidate stale entries instead of serving old data", async () => {
  process.env.DETAIL_CACHE_TTL_MS = "200";
  process.env.DETAIL_STALE_MS = "5000";
  let calls = 0;
  let mode = "ok";
  globalThis.fetch = async (url) => {
    expect(String(url)).toEndWith("/gyms/42/2026-12-22");
    calls++;
    if (mode === "404") return json({ error: "missing" }, 404);
    return json({
      rows: [{ created: "2026-12-22T00:00:00Z", count: calls }],
      trends: [],
    });
  };

  const first = await detail("42", "2026-12-22");
  expect(first.rows[0].count).toBe(1);
  await sleep(240);
  mode = "404";
  await expect(detail("42", "2026-12-22")).rejects.toMatchObject({ status: 404 });
  expect(calls).toBe(2);
  await expect(detail("42", "2026-12-22")).rejects.toMatchObject({ status: 404 });
  expect(calls).toBe(3);
  mode = "ok";
  const fresh = await detail("42", "2026-12-22");
  expect(fresh.rows[0].count).toBe(4);
});
