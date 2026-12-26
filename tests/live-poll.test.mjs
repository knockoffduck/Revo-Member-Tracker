import { afterEach, beforeEach, expect, test } from "bun:test";
import { GET } from "../src/pages/live.json.ts";
import { clearDataCaches } from "../src/lib/data.ts";

const realFetch = globalThis.fetch;
const snapshotPayload = {
  timestamp: "2026-12-25 00:00:00.000Z",
  gyms: [
    {
      id: "10245554",
      name: "Belmont",
      timezone: "Australia/Perth",
      address: "1 Test St",
      postcode: 6103,
      state: "WA",
      area_size: 1000,
      Squat_Racks: 4,
      longitude: 115.9,
      latitude: -31.95,
    },
  ],
  records: [
    { id: "r1", gym_id: "10245554", count: 5, percentage: 12, ratio: 1 },
  ],
  hours: { "10245554": [{ count: 4, percentage: 10 }] },
};
const detailPayload = {
  rows: [{ created: "2026-12-25T00:00:00Z", count: 5 }],
  trends: Array.from({ length: 7 }, (_, day) => ({
    dayOfWeek: day,
    slots: Array.from({ length: 96 }, (_, slot) => ({
      time: `${String(Math.floor(slot / 4)).padStart(2, "0")}:${String((slot % 4) * 15).padStart(2, "0")}`,
      average: slot,
      sampleCount: 10,
    })),
  })),
};

beforeEach(() => {
  clearDataCaches();
  detailPayload.rows = [{ created: "2026-12-25T00:00:00Z", count: 5 }];
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.endsWith("/snapshot")) {
      return Response.json(snapshotPayload);
    }
    if (target.endsWith("/gyms/counter-status")) {
      return Response.json({ reachable: true, checkedAt: "2026-12-25T00:00:00Z" });
    }
    if (target.includes("/gyms/10245554/")) {
      return Response.json(detailPayload);
    }
    return new Response(null, { status: 404 });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  clearDataCaches();
});

test("gym poll omits unchanged trends and is >50x smaller", async () => {
  const fullRes = await GET({
    url: new URL("http://test/live.json?gym=10245554"),
  });
  const fullText = await fullRes.clone().text();
  const full = JSON.parse(fullText);
  expect(full.trends.length).toBe(7);
  expect(typeof full.trendsHash).toBe("string");

  const liteRes = await GET({
    url: new URL(
      "http://test/live.json?gym=10245554&trendsHash=" +
        encodeURIComponent(full.trendsHash),
    ),
  });
  const liteText = await liteRes.text();
  const lite = JSON.parse(liteText);
  expect(lite.trends).toBeUndefined();
  expect(lite.trendsHash).toBe(full.trendsHash);
  expect(lite.rows).toEqual(detailPayload.rows);
  expect(lite.gym.gymName).toBe("Belmont");
  expect(lite.freshness.updatedAt).toBe("2026-12-25 00:00:00.000Z");
  expect(liteText.length * 50).toBeLessThan(fullText.length);
});

test("gym poll omits unchanged rows and trends for a compact heartbeat", async () => {
  const first = await (
    await GET({ url: new URL("http://test/live.json?gym=10245554") })
  ).json();
  expect(first.rows).toEqual(detailPayload.rows);
  expect(typeof first.rowsHash).toBe("string");
  const fullSize = JSON.stringify(first).length;

  const lite = await (
    await GET({
      url: new URL(
        "http://test/live.json?gym=10245554&rowsHash=" +
          encodeURIComponent(first.rowsHash) +
          "&trendsHash=" +
          encodeURIComponent(first.trendsHash),
      ),
    })
  ).json();
  expect(lite.rows).toBeUndefined();
  expect(lite.trends).toBeUndefined();
  expect(lite.rowsHash).toBe(first.rowsHash);
  expect(lite.trendsHash).toBe(first.trendsHash);
  expect(lite.gym.gymName).toBe("Belmont");
  expect(JSON.stringify(lite).length * 10).toBeLessThan(fullSize);

  detailPayload.rows.push({ created: "2026-12-25T00:15:00Z", count: 9 });
  clearDataCaches();
  const changed = await (
    await GET({
      url: new URL(
        "http://test/live.json?gym=10245554&rowsHash=" +
          encodeURIComponent(first.rowsHash) +
          "&trendsHash=" +
          encodeURIComponent(first.trendsHash),
      ),
    })
  ).json();
  expect(changed.rows.length).toBe(2);
  expect(changed.rowsHash).not.toBe(first.rowsHash);
  expect(changed.trends).toBeUndefined();
});

test("changed trends or mismatched hash returns full trends", async () => {
  const first = await (
    await GET({ url: new URL("http://test/live.json?gym=10245554") })
  ).json();
  const mismatch = await (
    await GET({
      url: new URL(
        "http://test/live.json?gym=10245554&trendsHash=stale",
      ),
    })
  ).json();
  expect(mismatch.trends.length).toBe(7);
  expect(mismatch.trendsHash).toBe(first.trendsHash);

  detailPayload.trends[0].slots[0].average = 42;
  clearDataCaches();
  const changed = await (
    await GET({
      url: new URL(
        "http://test/live.json?gym=10245554&trendsHash=" +
          encodeURIComponent(first.trendsHash),
      ),
    })
  ).json();
  expect(changed.trends).toBeDefined();
  expect(changed.trendsHash).not.toBe(first.trendsHash);
});

test("directory poll omits static gym fields until the snapshot changes", async () => {
  const { applyDirectoryPoll } = await import("../src/lib/live-poll.ts");
  const fullRes = await GET({ url: new URL("http://test/live.json") });
  const fullText = await fullRes.text();

  const changedRes = await GET({
    url: new URL("http://test/live.json?compact=1"),
  });
  const changedText = await changedRes.text();
  const changed = JSON.parse(changedText);
  expect(changed.changed).toBe(true);
  expect(changed.timestamp).toBe(snapshotPayload.timestamp);
  expect(changed.data).toEqual([["10245554", 5, 12]]);
  expect(changedText).not.toContain("address");
  expect(changedText.length).toBeLessThan(fullText.length);

  const unchangedRes = await GET({
    url: new URL(
      "http://test/live.json?compact=1&since=" +
        encodeURIComponent(snapshotPayload.timestamp),
    ),
  });
  const unchangedText = await unchangedRes.text();
  const unchanged = JSON.parse(unchangedText);
  expect(unchanged.changed).toBe(false);
  expect(unchanged.data).toBeUndefined();
  expect(unchangedText.length).toBeLessThan(changedText.length);

  const full = JSON.parse(fullText);
  const merged = applyDirectoryPoll(full.data, changed);
  expect(merged[0]).toMatchObject({
    gymId: "10245554",
    gymName: "Belmont",
    address: "1 Test St",
    count: 5,
    percentage: 12,
    created: snapshotPayload.timestamp,
  });

  snapshotPayload.records[0].count = 9;
  snapshotPayload.records[0].percentage = 21;
  snapshotPayload.timestamp = "2026-12-25 00:05:00.000Z";
  clearDataCaches();
  const newer = await (
    await GET({
      url: new URL(
        "http://test/live.json?compact=1&since=" +
          encodeURIComponent(changed.timestamp),
      ),
    })
  ).json();
  expect(newer.changed).toBe(true);
  const next = applyDirectoryPoll(merged, newer);
  expect(next[0].count).toBe(9);
  expect(next[0].percentage).toBe(21);
  expect(next[0].created).toBe("2026-12-25 00:05:00.000Z");
  expect(next[0].address).toBe("1 Test St");
  snapshotPayload.records[0].count = 5;
  snapshotPayload.records[0].percentage = 12;
  snapshotPayload.timestamp = "2026-12-25 00:00:00.000Z";
});
