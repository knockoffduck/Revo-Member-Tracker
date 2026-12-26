import type { Gym } from "../app/gyms/_types";

/** Compact wire format for the directory island's initial gym rows. */
export type CompactGym = [
  id: string,
  created: string,
  count: number,
  gymName: string,
  percentage: number | null,
  gymId: string,
  latitude: number | null,
  longitude: number | null,
  areaSize: number,
  state: string,
  timezone: string,
  squatRacks: number,
  postcode: number,
  address: string,
  suburb: string,
];

export function compactGyms(gyms: Gym[]): CompactGym[] {
  return gyms.map((gym) => [
    gym.id,
    gym.created,
    gym.count,
    gym.gymName,
    gym.percentage,
    gym.gymId,
    gym.latitude ?? null,
    gym.longitude ?? null,
    gym.areaSize,
    gym.state,
    gym.timezone,
    gym.squatRacks,
    gym.postcode,
    gym.address,
    gym.suburb,
  ]);
}

export function expandGyms(gyms: CompactGym[]): Gym[] {
  return gyms.map(
    ([
      id,
      created,
      count,
      gymName,
      percentage,
      gymId,
      latitude,
      longitude,
      areaSize,
      state,
      timezone,
      squatRacks,
      postcode,
      address,
      suburb,
    ]) => ({
      id,
      created,
      count,
      gymName,
      percentage,
      gymId,
      latitude: latitude ?? undefined,
      longitude: longitude ?? undefined,
      areaSize,
      state,
      timezone,
      squatRacks,
      postcode,
      address,
      suburb,
    }),
  );
}
