export type Gym = {
  id: string;
  created: string;
  count: number;
  gymName: string;
  /** Null when the latest reading has no percentage: unknown, not quiet. */
  percentage: number | null;
  gymId: string;
  latitude?: number | null;
  longitude?: number | null;
  areaSize: number;
  state: string;
  timezone: string;
  squatRacks: number;
  postcode: number;
  address: string;
  suburb: string;
};

export type SortKey =
  "percentage" | "perRack" | "count" | "areaSize" | "rackAmount" | "gymName";

export type SortOption = {
  key: SortKey;
  label: string;
  section: "occupancy" | "facilities" | "general";
};

export const SORT_OPTIONS: SortOption[] = [
  { key: "percentage", label: "Crowd level (% full)", section: "occupancy" },
  { key: "perRack", label: "Members per rack", section: "occupancy" },
  { key: "count", label: "Members now", section: "occupancy" },
  { key: "areaSize", label: "Gym size", section: "facilities" },
  { key: "rackAmount", label: "Squat racks", section: "facilities" },
  { key: "gymName", label: "Name", section: "general" },
];

export const getSortLabel = (key: SortKey): string => {
  const option = SORT_OPTIONS.find((opt) => opt.key === key);
  return option?.label || key;
};
