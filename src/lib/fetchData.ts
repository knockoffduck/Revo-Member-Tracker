export type TrendSlot = { time: string; average: number; sampleCount: number };
export type GymTrend = { dayOfWeek: number; slots: TrendSlot[] };
export type ChartReading = { created: string; count: number };
export type DataFreshness = {
  ageMinutes: number;
  stale: boolean;
  updatedAt: string;
  upstream: { reachable: boolean; checkedAt?: string } | null;
};
