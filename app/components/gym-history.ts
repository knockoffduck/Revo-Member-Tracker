import type { ChartReading } from "@/lib/chart-readings";
import { readCache } from "@/lib/read-cache";

const cached = readCache<ChartReading[]>(16);
const key = (gym: string, date: string) => new URLSearchParams({ gym, date, format: "chart" }).toString();

export function cachedHistory(gym: string, date: string) {
  return cached.peek(key(gym, date));
}

export function loadHistory(gym: string, date: string) {
  const params = key(gym, date);
  return cached(params, 60000, async () => {
    const response = await fetch(`/api/db/gym-history?${params}`);
    if (!response.ok) throw new Error("History unavailable");
    return response.json();
  });
}
