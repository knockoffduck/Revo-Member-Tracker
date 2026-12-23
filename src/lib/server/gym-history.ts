import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { chartReadings, type ChartReading } from "../chart-readings";
import { readCache } from "../read-cache";
import {
  findTrackerGymByName,
  getTrackerDayRows,
  type TrackerGym,
} from "./tracker-db";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const DATE_FORMAT = "YYYY-MM-DD";
const tableGymCache = readCache<TrackerGym | null>(512);
const chartCache = readCache<ChartReading[]>(256);

export function resolveGymDate(tz: string, date?: string) {
  const today = dayjs().tz(tz).startOf("day");
  if (!date || !dayjs(date, DATE_FORMAT, true).isValid()) {
    return { selectedDay: today, today: today.format(DATE_FORMAT) };
  }
  const requested = dayjs.tz(date, DATE_FORMAT, tz).startOf("day");
  const maxPlannable = today.add(7, "day");
  if (requested.isAfter(maxPlannable)) {
    return { selectedDay: maxPlannable, today: today.format(DATE_FORMAT) };
  }
  return { selectedDay: requested, today: today.format(DATE_FORMAT) };
}

export type GymMeta = {
  id: string;
  name: string;
  timezone: string;
  address: string;
  postcode: number;
  state: string;
  areaSize: number;
  latitude: number | null;
  longitude: number | null;
  squatRacks: number;
};

export async function getGymMeta(name: string): Promise<GymMeta | null> {
  try {
    const gym = await tableGymCache(name, 5 * 60 * 1000, () =>
      findTrackerGymByName(name),
    );
    if (!gym) return null;
    return {
      id: gym.id,
      name: gym.name,
      timezone: gym.timezone || "Australia/Perth",
      address: gym.address,
      postcode: gym.postcode,
      state: gym.state,
      areaSize: gym.area_size,
      latitude: gym.latitude,
      longitude: gym.longitude,
      squatRacks: gym.Squat_Racks,
    };
  } catch (error) {
    console.error("Error fetching gym metadata", error);
    return null;
  }
}

async function dayRows(meta: GymMeta, date?: string, fields = "") {
  const { selectedDay } = resolveGymDate(
    meta.timezone || "Australia/Perth",
    date,
  );
  return getTrackerDayRows(
    meta.id,
    selectedDay.format(DATE_FORMAT),
    meta.timezone || "Australia/Perth",
    fields,
  );
}

export async function getGymStats(
  gymName: string,
  date?: string,
  gymMeta?: GymMeta | null,
) {
  const meta = gymMeta ?? (await getGymMeta(gymName));
  if (!meta?.id) return [];
  const rows = await dayRows(meta, date);
  return rows.map((record) => ({
    id: `${meta.id}-${String(record.created)}`,
    created: String(record.created),
    count: Number(record.count ?? 0),
    ratio: meta.areaSize ? Math.round((Number(record.count ?? 0) / meta.areaSize) * 100) : 0,
    gymName,
    percentage: record.percentage == null ? null : Number(record.percentage),
    gymId: meta.id,
    latitude: meta.latitude,
    longitude: meta.longitude,
    areaSize: meta.areaSize,
    state: meta.state,
    timezone: meta.timezone,
    squatRacks: meta.squatRacks,
    postcode: meta.postcode,
    address: meta.address,
  }));
}

export async function getChartReadings(
  gymName: string,
  date: string,
  gymMeta: GymMeta | null,
) {
  const meta = gymMeta ?? (await getGymMeta(gymName));
  if (!meta?.id) return [];
  const zone = meta.timezone || "Australia/Perth";
  const past = date < resolveGymDate(zone).today;
  const key = JSON.stringify([meta.id, date, zone, past ? "archive" : "today"]);
  return chartCache(key, past ? 300000 : 30000, async () => {
    const rows = await dayRows(meta, date, "created,count");
    return chartReadings(
      rows.map((row) => ({
        created: String(row.created),
        count: Number(row.count ?? 0),
      })),
      zone,
    );
  });
}

export function clearGymHistoryCaches() {
  chartCache.clear();
  tableGymCache.clear();
}
