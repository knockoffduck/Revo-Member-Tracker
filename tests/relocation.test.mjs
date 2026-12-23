import { expect, mock, test } from "bun:test";

const timestamp = "2026-12-15 00:00:00.000Z";
const gyms = ["Cockburn", "Cockburn (Original)", "Success"].map((name, i) => ({
    id: String(i), name, active: true, latitude: -32.1, longitude: 115.83,
    area_size: 1000, postcode: 6000, state: "WA", timezone: "Australia/Perth",
    address: "Test Street", Squat_Racks: 1,
}));
const readings = gyms.map(({ id, name }) => ({
    id: `row-${id}`, gym_id: id, gym_name: name, count: 25, percentage: 10,
    ratio: 40, created: timestamp,
}));
mock.module("@/lib/current-user", () => ({ getCurrentUser: async () => null }));
mock.module("@/lib/server/tracker-db", () => ({
    findTrackerGymByName: async (name) => {
        const gym = gyms.find((gym) => gym.name === name);
        return gym ? { ...gym, area_size: gym.area_size, Squat_Racks: gym.Squat_Racks } : null;
    },
    getAllTrackerTrends: async () => ({}),
    getLatestSnapshotFromDb: async () => ({
        timestamp,
        payload: { timestamp, gyms, records: readings },
    }),
    getTrackerDayRows: async () => [],
    getTrackerReadingRowsForGyms: async () => [],
}));

test("the original club never ranks or appears nearby, even with a live count", async () => {
    const { getGyms, getNearbyGyms, clearDataCaches } = await import("../lib/fetchData");
    for (const count of [0, 1, 150]) {
        readings[1].count = count;
        clearDataCaches();
        expect((await getGyms()).data.map(g => g.gymName).sort()).toEqual(["Cockburn", "Success"]);
        expect((await getNearbyGyms("Cockburn")).map(g => g.gymName)).toEqual(["Success"]);
    }
});
