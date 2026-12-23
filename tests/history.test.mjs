import { expect, test } from "bun:test";
import { hoursFor } from "../src/lib/replay-history";
import { readingAge } from "../src/lib/freshness";

test("only completed hours appear and missing hours stay empty", () => {
    const data = { a: { "2026-10-04T01": [12, null], "2026-10-04T03": [25, 50] } };
    expect(hoursFor({ until: 200, data }, ["a"], 200, "2026-10-04", 3))
        .toEqual([[null, { count: 12, percentage: null }, null]]);
});
test("an incomplete or outdated replay uses the raw fallback", () => {
    for (const until of [99, 3600101]) {
        expect(hoursFor({ until, data: {} }, ["a"], 100, "2026-10-04", 1)).toBeNull();
    }
});
test("cached results retain the reading time across stale and future boundaries", () => {
    const stamp = "2026-12-12 09:00:00.000Z";
    const now = Date.parse("2026-12-12T09:20:00Z");
    expect(readingAge(stamp, 20, now)).toEqual({ ageMinutes: 20, stale: true });
    expect(readingAge(stamp, 20, now - 1)?.stale).toBe(false);
    expect(readingAge(stamp, 20, now - 3600000)?.ageMinutes).toBe(0);
    expect(readingAge("invalid", 20)).toBeNull();
});
