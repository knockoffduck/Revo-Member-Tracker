import { expect, test } from "bun:test";
import { compactReplayPins, expandReplayPins } from "../src/lib/replay-props.ts";

test("compact replay props round-trip every series slot", () => {
  const pins = [
    {
      lat: -31.95,
      lng: 115.86,
      id: "a",
      name: "Alpha",
      state: "WA",
      time: "08:30",
      date: "today",
      zone: "AWST",
      closed: false,
      series: [
        null,
        { count: 0, percentage: 0 },
        { count: 42, percentage: 50.5 },
        { count: 12, percentage: null },
      ],
    },
  ];
  expect(expandReplayPins(compactReplayPins(pins))).toEqual(pins);
});

test("compact replay props round long percentages to two decimals but keep thresholds exact", () => {
  const base = {
    lat: -31.95,
    lng: 115.86,
    id: "a",
    name: "Alpha",
    state: "WA",
    time: "08:30",
    date: "today",
    zone: "AWST",
    closed: false,
  };
  const [pin] = expandReplayPins(
    compactReplayPins([
      {
        ...base,
        series: [
          { count: 42, percentage: 44.761904761904766 },
          { count: 20, percentage: 29.95642701525054 },
          { count: 70, percentage: 69.996 },
        ],
      },
    ]),
  );
  expect(pin.series).toEqual([
    { count: 42, percentage: 44.76 },
    { count: 20, percentage: 29.96 },
    { count: 70, percentage: 69.996 },
  ]);
});
