import { expect, test } from "bun:test";
import { gymSchema, gymUpdateSchema } from "../src/lib/server/gym-schema";

test("partial gym updates do not inherit create defaults", () => {
  const parsed = gymUpdateSchema.parse({ active: 1 });
  expect(parsed).toEqual({ active: 1 });
  expect("timezone" in parsed).toBe(false);
  expect("squatRacks" in parsed).toBe(false);
});

test("gym updates can explicitly clear coordinates", () => {
  expect(gymUpdateSchema.parse({ latitude: null, longitude: null })).toEqual({
    latitude: null,
    longitude: null,
  });
});

test("gym schema rejects invalid timezones and accepts IANA names", () => {
  const base = {
    name: "Test Gym",
    state: "WA",
    areaSize: 1000,
    address: "1 Test St",
    postcode: 6000,
    active: 1,
  };
  expect(gymSchema.safeParse({ ...base, timezone: "Australia/Perth" }).success).toBe(true);
  expect(gymSchema.safeParse({ ...base, timezone: "Not/AZone" }).success).toBe(false);
});
