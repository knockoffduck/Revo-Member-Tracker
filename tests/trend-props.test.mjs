import { expect, test } from "bun:test";
import { compactGymTrends, expandGymTrends } from "../src/lib/trend-props.ts";

test("compact trend props round-trip every slot value", () => {
  const trends = [
    {
      dayOfWeek: 1,
      slots: [
        { time: "00:00", average: 12.3456789, sampleCount: 0 },
        { time: "00:15", average: 0, sampleCount: 7 },
      ],
    },
  ];
  expect(expandGymTrends(compactGymTrends(trends))).toEqual(trends);
});

test("compact trend props omit the fixed 15-minute timestamps", () => {
  const trends = [
    {
      dayOfWeek: 2,
      slots: [
        { time: "00:00", average: 12, sampleCount: 3 },
        { time: "00:15", average: 0, sampleCount: 7 },
      ],
    },
  ];
  const compact = compactGymTrends(trends);
  expect(compact).toEqual([[2, true, [12, 3, 0, 7]]]);
  expect(expandGymTrends(compact)).toEqual(trends);
});

test("compact trend props keep timestamps when slots are not on the 15-minute grid", () => {
  const trends = [
    {
      dayOfWeek: 3,
      slots: [
        { time: "05:30", average: 12, sampleCount: 3 },
        { time: "06:00", average: 4, sampleCount: 7 },
      ],
    },
  ];
  const compact = compactGymTrends(trends);
  expect(compact[0][1]).toBe(false);
  expect(expandGymTrends(compact)).toEqual(trends);
});
