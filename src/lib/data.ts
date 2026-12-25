import type { Gym } from "../app/gyms/_types";
import type { ChartReading, GymTrend } from "./fetchData";
import { movedTo } from "./revo-location";
import { gymAccess } from "./gym-hours";
import { location, type ReplayPin } from "./replay-map";
import { safeTimeZone } from "./timezone";
type Club = {
  id: string;
  name: string;
  timezone: string;
  address: string;
  postcode: number;
  state: string;
  area_size: number;
  Squat_Racks: number;
  longitude: number;
  latitude: number;
};
type Raw = {
  timestamp: string;
  gyms: Club[];
  records: {
    id: string;
    gym_id: string;
    count: number;
    percentage: number | null;
  }[];
  hours: Record<string, ReplayPin["series"]>;
};
export class DataServiceError extends Error {
  constructor(readonly status: number) {
    super("Data service HTTP " + status);
  }
}
async function get<T>(path: string): Promise<T> {
  const r = await fetch(
    (process.env.DATA_API || "http://127.0.0.1:4111") + path,
    { signal: AbortSignal.timeout(6000) },
  );
  if (!r.ok) throw new DataServiceError(r.status);
  return r.json();
}
export async function snapshot() {
  const [snapshotData, counter] = await Promise.all([
    get<Raw>("/snapshot"),
    get<{ reachable: boolean; checkedAt?: string }>("/gyms/counter-status").catch(
      () => null,
    ),
  ]);
  const { timestamp, gyms, records, hours } = snapshotData;
  const meta = new Map(gyms.map((g) => [g.id, g]));
  const data: Gym[] = records
    .flatMap((r) => {
      const g = meta.get(r.gym_id);
      if (!g || movedTo(g.name)) return [];
      return [
        {
          id: r.id,
          created: timestamp,
          gymId: g.id,
          gymName: g.name,
          count: r.count,
          percentage: r.percentage,
          areaSize: g.area_size,
          squatRacks: g.Squat_Racks,
          address: g.address,
          postcode: g.postcode,
          state: g.state,
          latitude: g.latitude,
          longitude: g.longitude,
          timezone: g.timezone || "Australia/Perth",
        },
      ];
    })
    .sort((a, b) => a.gymName.localeCompare(b.gymName));
  const fetchedAt = Date.now();
  const ageMinutes = Math.max(
    0,
    Math.floor((fetchedAt - Date.parse(timestamp)) / 60000),
  );
  return {
    data,
    timestamp,
    hours,
    fetchedAt,
    freshness: {
      stale: ageMinutes >= 20,
      ageMinutes,
      updatedAt: timestamp,
      upstream: counter,
    },
  };
}
export function pins(s: Awaited<ReturnType<typeof snapshot>>): ReplayPin[] {
  const clocks = new Map<
    string,
    { time: string; date: string; zone: string; hour: number }
  >();
  return s.data.flatMap((g) => {
    const position = location(g);
    if (!position) return [];
    const timeZone = safeTimeZone(g.timezone);
    if (!clocks.has(timeZone)) {
      const stamp = new Date(s.timestamp.replace(" ", "T"));
      const date = new Intl.DateTimeFormat("en-AU", {
        timeZone,
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const hour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone,
          hourCycle: "h23",
          hour: "2-digit",
        }).format(stamp),
      );
      const time = stamp.toLocaleTimeString("en-AU", {
        timeZone,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
      const zone =
        new Intl.DateTimeFormat("en-AU", { timeZone, timeZoneName: "short" })
          .formatToParts(stamp)
          .find((p) => p.type === "timeZoneName")?.value ?? timeZone;
      clocks.set(timeZone, {
        time,
        hour,
        zone,
        date:
          date.format(stamp) === date.format(s.fetchedAt)
            ? "today"
            : date.format(stamp).slice(0, -5),
      });
    }
    const { hour, ...clock } = clocks.get(timeZone)!;
    return [
      {
        ...position,
        ...clock,
        id: g.gymId,
        name: g.gymName,
        state: g.state,
        closed: !!gymAccess(g, s.fetchedAt)?.closed,
        series: [
          ...Array.from(
            { length: hour },
            (_, i) => s.hours[g.gymId]?.[i] ?? null,
          ),
          { count: g.count, percentage: g.percentage },
        ],
      },
    ];
  });
}
export const detail = (id: string, date: string) =>
  get<{ rows: ChartReading[]; trends: GymTrend[] }>(
    "/gyms/" + encodeURIComponent(id) + "/" + date,
  );
