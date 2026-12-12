import type { Gym } from "@/app/gyms/_types";

export function sortGyms(gyms: Gym[], sort: { key: string; direction: "asc" | "desc" }) {
    let latestData = [...gyms];
    // Apply area/rack filters
    if (sort.key === "areaSize") {
        latestData = latestData.filter((g) => g.areaSize >= 1);
    }
    if (sort.key === "rackAmount") {
        latestData = latestData.filter((g) => g.squatRacks >= 1);
    }

    // Apply sorting
    const direction = sort.direction === "asc" ? 1 : -1;
    if (sort.key === "gymName") {
        latestData.sort((a, b) => direction * a.gymName.localeCompare(b.gymName));
    } else if (sort.key === "areaSize") {
        latestData.sort((a, b) => direction * (a.areaSize - b.areaSize));
    } else if (sort.key === "count") {
        latestData.sort((a, b) => direction * (a.count - b.count));
    } else if (sort.key === "rackAmount") {
        latestData.sort((a, b) => direction * (a.squatRacks - b.squatRacks));
    } else {
        // Unknown percentage sorts last in both directions, never as 0%.
        const pct = (gym: Gym) => gym.percentage ?? (direction === 1 ? 101 : -1);
        latestData.sort((a, b) => direction * (pct(a) - pct(b)));
    }

    if (sort.key === "perRack") {
        latestData.sort((a, b) => {
            const ratioA = a.squatRacks > 0 ? a.count / a.squatRacks : Infinity;
            const ratioB = b.squatRacks > 0 ? b.count / b.squatRacks : Infinity;
            return sort.direction === "asc" ? ratioA - ratioB : ratioB - ratioA;
        });
    }

    return latestData;
}
