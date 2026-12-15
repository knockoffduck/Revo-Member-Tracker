import type { ChartReading } from "@/lib/chart-readings";
import { readCache } from "@/lib/read-cache";

const cached = readCache<ChartReading[]>(16);
export function loadHistory(gym: string, date: string) {
  const params = new URLSearchParams({ gym, date, format: "chart" });
  return cached(params.toString(), 60000, async () => {
    const response = await fetch(`/api/db/gym-history?${params}`);
    if (!response.ok) throw new Error("History unavailable");
    return response.json();
  });
}
