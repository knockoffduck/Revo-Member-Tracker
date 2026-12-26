import type { Gym } from "@/app/gyms/_types";

export function sortGyms(
  gyms: Gym[],
  sort: { key: string; direction: "asc" | "desc" },
) {
  let latestData = [...gyms];
  if (sort.key === "areaSize") {
    latestData = latestData.filter((g) => g.areaSize >= 1);
  }
  if (sort.key === "rackAmount") {
    latestData = latestData.filter((g) => g.squatRacks >= 1);
  }

  const direction = sort.direction === "asc" ? 1 : -1;
  if (sort.key === "gymName") {
    latestData.sort((a, b) => direction * a.gymName.localeCompare(b.gymName));
  } else if (sort.key === "areaSize") {
    latestData.sort((a, b) => direction * (a.areaSize - b.areaSize));
  } else if (sort.key === "count") {
    latestData.sort((a, b) => direction * (a.count - b.count));
  } else if (sort.key === "rackAmount") {
    latestData.sort((a, b) => direction * (a.squatRacks - b.squatRacks));
  } else if (sort.key === "perRack") {
    latestData.sort((a, b) => {
      const aZero = a.squatRacks <= 0;
      const bZero = b.squatRacks <= 0;
      if (aZero !== bZero) return aZero ? 1 : -1;
      if (aZero) return 0;
      const ratioA = a.count / a.squatRacks;
      const ratioB = b.count / b.squatRacks;
      return sort.direction === "asc" ? ratioA - ratioB : ratioB - ratioA;
    });
  } else {
    const pct = (gym: Gym) => gym.percentage ?? (direction === 1 ? 101 : -1);
    latestData.sort((a, b) => direction * (pct(a) - pct(b)));
  }

  return latestData;
}
