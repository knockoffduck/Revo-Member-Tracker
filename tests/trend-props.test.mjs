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
