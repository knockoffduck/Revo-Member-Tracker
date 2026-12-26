import { test } from "node:test";
import assert from "node:assert/strict";
import { location } from "../src/lib/replay-location";
import { mainCluster } from "../src/lib/replay-map";
import coords from "../src/lib/club-coordinates.json";

test("use official locations when database coordinates are missing or duplicated", () => {
  const empty = { latitude: 0, longitude: 0, postcode: 0 };
  for (const gymName of Object.keys(coords)) {
    const p = location({ ...empty, gymName });
    assert.ok(
      p && p.lat < -9 && p.lat > -46 && p.lng > 110 && p.lng < 156,
      gymName,
    );
  }
  assert.notDeepEqual(
    location({ ...empty, gymName: "Cockburn" }),
    location({
      ...empty,
      gymName: "Cockburn (Original)",
      latitude: -32.126,
      longitude: 115.8399,
    }),
  );
  assert.ok(location({ ...empty, gymName: "Byford" }));
  assert.ok(location({ ...empty, gymName: "Busselton" }));
});
test("new clubs can use database or postcode coordinates", () => {
  assert.deepEqual(
    location({
      gymName: "New club",
      latitude: -27,
      longitude: 153,
      postcode: 0,
    }),
    { lat: -27, lng: 153 },
  );
  assert.ok(location({ gymName: "Altona North", postcode: 3025 }));
  assert.ok(location({ gymName: "Knox", postcode: 3152 }));
  assert.equal(location({ gymName: "Unknown", postcode: 0 }), undefined);
});
test("jump to the metro area without fitting distant regional gyms", () => {
  for (const [state, city, central, second, regional] of [
    ["WA", "Perth", "Balcatta", "Innaloo", "Busselton"],
    ["VIC", "Melbourne", "Richmond", "Braybrook", "Ballarat"],
    ["NSW", "Sydney", "Pitt St", "Castle Hill", "Shellharbour"],
    ["SA", "Adelaide", "Glenelg", "Marion", "Ballarat"],
  ]) {
    const gyms = [central, second, regional].map((gymName) =>
      location({ gymName, postcode: 0 })!,
    );
    const group = mainCluster(state, gyms);
    assert.equal(group.city, city);
    assert.deepEqual(group.points, gyms.slice(0, 2));
  }
});
