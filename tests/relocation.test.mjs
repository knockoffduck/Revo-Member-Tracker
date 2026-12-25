import { expect, test } from "bun:test";

const timestamp = "2026-12-15 00:00:00.000Z";
const gyms = ["Cockburn", "Cockburn (Original)", "Success"].map((name, i) => ({
  id: String(i),
  name,
  active: true,
  latitude: -32.1,
  longitude: 115.83,
  area_size: 1000,
  postcode: 6000,
  state: "WA",
  timezone: "Australia/Perth",
  address: "Test Street",
  Squat_Racks: 1,
}));
const records = gyms.map(({ id }) => ({
  id: `row-${id}`,
  gym_id: id,
  count: 25,
  percentage: 10,
  ratio: 40,
}));

const originalFetch = globalThis.fetch;
test("the original club never appears in the snapshot", async () => {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ timestamp, gyms, records, hours: {} }),
      { status: 200 },
    );
  try {
    const { snapshot, pins, clearDataCaches } = await import("../src/lib/data");
    clearDataCaches();
    const data = await snapshot();
    clearDataCaches();
    expect(data.data.map((g) => g.gymName).sort()).toEqual(["Cockburn", "Success"]);
    const pinNames = pins(data).map((p) => p.name);
    expect(pinNames).toContain("Cockburn");
    expect(pinNames).toContain("Success");
    expect(pinNames).not.toContain("Cockburn (Original)");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
