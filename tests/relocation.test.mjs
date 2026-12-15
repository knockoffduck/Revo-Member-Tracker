import { expect, mock, test } from "bun:test";

const gyms = ["Cockburn", "Cockburn (Original)", "Success"].map((name, i) => ({
    id: String(i), name, active: true, latitude: -32.1, longitude: 115.83,
}));
const readings = gyms.map(({ id, name }) => ({
    gym_id: id, gym_name: name, count: 25, percentage: 10,
}));
mock.module("@/lib/current-user", () => ({ getCurrentUser: async () => null }));
mock.module("@/lib/server/pocketbase", () => ({
    createPublicPb: () => ({
        filter: () => "",
        collection: (name) => ({
            getList: async () => ({ items: [{ created: "2026-12-15", ...gyms[0] }] }),
            getFullList: async () => name === "Revo_Gyms" ? gyms : readings,
        }),
    }),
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
