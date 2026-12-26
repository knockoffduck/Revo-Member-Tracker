import { expect, test } from "bun:test";
import { compactGyms, expandGyms } from "../src/lib/gym-props.ts";

test("compact gym props round-trip rows with missing coordinates", () => {
  const gyms = [
    {
      id: "row-1",
      created: "2026-12-26 10:00:00.000Z",
      count: 47,
      gymName: "Belmont",
      percentage: 44.761904761904766,
      gymId: "11754577",
      latitude: undefined,
      longitude: undefined,
      areaSize: 1050,
      state: "VIC",
      timezone: "Australia/Melbourne",
      squatRacks: 5,
      postcode: 3216,
      address: "1 Test Street",
      suburb: "Belmont",
    },
  ];
  expect(expandGyms(compactGyms(gyms))).toEqual(gyms);
});
