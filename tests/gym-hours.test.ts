import assert from "node:assert/strict";
import { test } from "bun:test";
import { gymAccess } from "../src/lib/gym-hours";

function closed(
  gymName: string,
  instant: string,
  timezone = "Australia/Melbourne",
) {
  return gymAccess({ gymName, timezone }, Date.parse(instant))?.closed ?? false;
}
test("opening is inclusive, closing exclusive, including half hours", () => {
  assert.ok(closed("Pitt St", "2026-12-14T05:59+11:00", "Australia/Sydney"));
  assert.ok(!closed("Pitt St", "2026-12-14T06:00+11:00", "Australia/Sydney"));
  assert.ok(!closed("Pitt St", "2026-12-14T21:29+11:00", "Australia/Sydney"));
  assert.ok(closed("Pitt St", "2026-12-14T21:30+11:00", "Australia/Sydney"));
});
test("local weekday, weekend and daylight saving", () => {
  assert.ok(!closed("Southland", "2026-12-11T20:00Z"));
  assert.ok(closed("Southland", "2026-12-12T20:00Z"));
  assert.ok(!closed("Southland", "2026-12-12T21:00Z"));
  assert.ok(closed("Knox", "2026-12-12T02:00Z"));
  assert.ok(!closed("Chadstone", "2026-06-11T19:00Z"));
  assert.ok(closed("Chadstone", "2026-06-12T11:00Z"));
});
test("former refit closure notices have expired", () => {
  for (const name of ["Canning Vale", "Forest Hill"]) {
    assert.ok(!closed(name, "2026-12-15T12:59Z"));
    assert.ok(!closed(name, "2026-12-25T00:00Z", "Australia/Perth"));
  }
});
test("24-hour and unverified gyms remain visible", () => {
  for (const name of ["Mirrabooka", "Cockburn (Original)", "New gym"])
    assert.ok(!closed(name, "2026-12-12T16:00Z", "Australia/Perth"));
});
