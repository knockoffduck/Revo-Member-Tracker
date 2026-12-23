import { expect, test } from "bun:test";
import { buildScale, buildTimeline } from "../src/lib/chart-data";

const sample = (time, count) => ({ created: `2026-12-15T${time}:00Z`, count });

test("chart timeline keeps gaps and uses the freshest reading in each 15 minute slot", () => {
  const timeline = buildTimeline([
    sample("07:00", 19),
    sample("07:05", 0),
    sample("07:15", 22),
    sample("08:00", 43),
  ]);
  expect(timeline.find((p) => p.key === "07:00")?.count).toBe(0);
  expect(timeline.find((p) => p.key === "07:15")?.count).toBe(22);
  expect(timeline.find((p) => p.key === "07:30")?.count).toBeNull();
});

test("future activity contains only typical data and scales stay readable", () => {
  const timeline = buildTimeline([], [
    { time: "10:00", average: 12.5, sampleCount: 5 },
    { time: "10:15", average: 18, sampleCount: 6 },
  ]);
  expect(timeline.find((p) => p.key === "10:00")?.average).toBe(12.5);
  expect(timeline.every((p) => p.count === null)).toBe(true);
  expect(buildScale([0, 43]).ticks).toEqual([0, 10, 20, 30, 40, 50]);
  expect(buildScale([]).max).toBe(10);
});
