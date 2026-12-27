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
        { count: 42, percentage: 51 },
        { count: 12, percentage: null },
      ],
    },
  ];
  expect(expandReplayPins(compactReplayPins(pins))).toEqual(pins);
});

test("compact replay props round percentages to whole numbers but keep thresholds exact", () => {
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
    { count: 42, percentage: 45 },
    { count: 20, percentage: 29.96 },
    { count: 70, percentage: 70 },
  ]);
});

test("compact replay props keep values that would cross a level boundary", () => {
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
          { count: 1, percentage: 29.6 },
          { count: 2, percentage: 29.4 },
          { count: 3, percentage: 30.4 },
          { count: 4, percentage: 70.004 },
          { count: 5, percentage: 70.6 },
        ],
      },
    ]),
  );
  expect(pin.series.map((slot) => slot?.percentage)).toEqual([
    29.6,
    29,
    30,
    70.004,
    71,
  ]);
});
