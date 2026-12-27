import { afterEach, beforeEach, expect, test } from "bun:test";
import { mergeReplayPins } from "../src/lib/replay-poll.ts";
import { GET } from "../src/pages/live.json.ts";

const pin = (id, series, extra = {}) => ({
  id,
  name: "Gym " + id,
  state: "WA",
  lat: -31.9,
  lng: 115.8,
  closed: false,
  time: "8:00 am",
  date: "today",
  zone: "AWST",
  series,
  ...extra,
});
const current = (count) => ({ count, percentage: count * 2 });
const clock = { time: "8:00 am", date: "today", zone: "AWST" };

test("mergeReplayPins updates current slot and preserves static pin fields", () => {
  const existing = [pin("a", [null, current(1)]), pin("b", [null, current(2)])];
  const merged = mergeReplayPins(existing, {
    clocks: [clock],
    all: [
      ["a", true, 2, 9, 18, 0],
      ["b", false, 2, 8, 16, 0],
    ],
  });
  expect(merged).toEqual([
    { ...existing[0], closed: true, series: [null, current(9)] },
    { ...existing[1], series: [null, current(8)] },
  ]);
});

test("mergeReplayPins handles rollover reset, removal and unknown pins", () => {
  const existing = [pin("a", [null, null, current(1)]), pin("b", [null, current(2)])];
  // Hour growth is left to a full refresh so the server's hourly rollup stays exact.
  expect(
    mergeReplayPins(existing, {
      clocks: [clock],
      all: [["a", false, 4, 3, 6, 0]],
    }),
  ).toBeNull();

  const reset = mergeReplayPins(existing, {
    clocks: [clock],
    all: [["a", false, 2, 4, 8, 0]],
  });
  expect(reset?.[0].series).toEqual([null, current(4)]);

  expect(
    mergeReplayPins(existing, {
      clocks: [clock],
      all: [["new", false, 1, 1, 2, 0]],
    }),
  ).toBeNull();
  expect(
    mergeReplayPins(existing, {
      clocks: [],
      all: [["a", false, 1, 1, 2, 0]],
    }),
  ).toBeNull();
});

const realFetch = globalThis.fetch;
const gyms = Array.from({ length: 30 }, (_, i) => ({
  id: String(i + 1),
  name: `Gym ${i + 1}`,
  timezone: "Australia/Perth",
  address: "x",
  postcode: 6105,
  state: "WA",
  area_size: 1000,
  Squat_Racks: 4,
  longitude: 115.8 + i * 0.001,
  latitude: -31.9,
}));
const records = gyms.map((g, i) => ({
  id: "r" + g.id,
  gym_id: g.id,
  count: i + 1,
  percentage: 10,
  ratio: 1,
}));
beforeEach(() => {
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/gyms/counter-status")) {
      return Response.json({ reachable: true, checkedAt: "2026-12-25T00:03:00Z" });
    }
    return Response.json({
      timestamp: "2026-12-25 00:03:00.000Z",
      gyms,
      records,
      hours: Object.fromEntries(gyms.map((g) => [g.id, [{ count: 1, percentage: 1 }]])),
    });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("compact replay response omits static pins/series and is much smaller", async () => {
  const full = await (await GET({ url: new URL("http://test/live.json?replay") })).json();
  const compactRes = await GET({ url: new URL("http://test/live.json?replay&current=1") });
  const compact = await compactRes.json();
  expect(full.all.length).toBe(30);
  expect(compact.all.length).toBe(30);
  expect(compact.clocks.length).toBe(1);
  expect(compact.all[0]).toEqual([
    "1",
    false,
    full.all[0].series.length,
    full.all[0].series.at(-1).count,
    full.all[0].series.at(-1).percentage,
    0,
  ]);
  const fullSize = Buffer.byteLength(JSON.stringify(full));
  const compactSize = Buffer.byteLength(JSON.stringify(compact));
  expect(compactSize).toBeLessThan(fullSize / 2);

  const unchangedRes = await GET({
    url: new URL(
      "http://test/live.json?replay&current=1&since=" +
        encodeURIComponent(full.freshness.updatedAt),
    ),
  });
  const unchanged = await unchangedRes.json();
  expect(unchanged.changed).toBe(false);
  expect(unchanged.all).toBeUndefined();
  expect(unchanged.freshness).toEqual(full.freshness);
  expect(Buffer.byteLength(JSON.stringify(unchanged))).toBeLessThan(
    compactSize / 2,
  );
});
