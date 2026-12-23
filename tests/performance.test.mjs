import { expect, test } from "bun:test";
import { chartReadings } from "../src/lib/chart-readings";
import { readCache } from "../src/lib/read-cache";

test("chart wall times preserve repeated hours, DST gaps, half hours and zero counts", () => {
    const times = ["2026-04-04 15:05:00.000Z", "2026-04-04 16:05:00.000Z",
        "2026-10-03 15:55:00.000Z", "2026-10-03 16:05:00.000Z"];
    const rows = times.map((created, count) => ({ created, count, address: "unused" }));
    expect(chartReadings(rows, "Australia/Sydney")).toEqual([
        { created: "2026-04-05T02:05:00Z", count: 0 },
        { created: "2026-04-05T02:05:00Z", count: 1 },
        { created: "2026-10-04T01:55:00Z", count: 2 },
        { created: "2026-10-04T03:05:00Z", count: 3 },
    ]);
    expect(chartReadings(rows, "Australia/Darwin")[0].created).toBe("2026-04-05T00:35:00Z");
});

test("reads share in-flight work, retry after failure and evict old dates", async () => {
    const cache = readCache(2);
    let calls = 0;
    const load = async () => ++calls;
    const get = key => cache(key, 60000, load);
    await expect(cache("a", 60000, async () => { throw Error("offline"); })).rejects.toThrow();
    expect(await Promise.all([get("a"), get("a"), get("b")])).toEqual([1, 1, 2]);
    expect(await get("c")).toBe(3);
    expect(await get("a")).toBe(4);
    expect(await cache("expired", 0, load)).toBe(5);
    expect(await get("expired")).toBe(6);
});

test("a resolved reading is available synchronously until eviction", async () => {
    const cache = readCache(1);
    const pending = cache("first", 60000, async () => [0, 1]);
    expect(cache.peek("first")).toBeUndefined();
    expect(await pending).toEqual([0, 1]);
    expect(cache.peek("first")).toEqual([0, 1]);
    await cache("second", 60000, async () => []);
    expect(cache.peek("first")).toBeUndefined();
    expect(cache.peek("second")).toEqual([]);
});

test("compact trends round trip sparse slots without rounding", async () => {
    const { packTrends, unpackTrends } = await import("../src/lib/compact-trends");
    const days = [{ dayOfWeek: 6, slots: [
        { time: "00:15", average: 0, sampleCount: 0 },
        { time: "21:45", average: 17.375, sampleCount: 8 },
    ] }, { dayOfWeek: 1, slots: [] }];
    expect(unpackTrends(packTrends(days))).toEqual(days);
});
