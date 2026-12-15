import { readCache } from "./read-cache";
import { chartReadings, type ChartReading } from "./chart-readings";
import { movedTo } from "./revo-location";
import { readingAge } from "./freshness";
import { hoursFor } from "./replay-history";
import { sortGyms } from "./sortGyms";
import { Gym, GymResponse } from "@/app/gyms/_types";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { createPublicPb } from "@/lib/server/pocketbase";
import type PocketBase from "pocketbase";
import { getCurrentUser } from "@/lib/current-user";
import { calculateDistance, getPostcodeCoordinates } from "./postcodeData";
import { unstable_cache } from "next/cache";

// Extend dayjs with necessary plugins for timezone handling
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

// Disable caching for Next.js fetch requests made by functions in this file
// Ensures fresh data is always fetched.
export const revalidate = 0;
const TRENDS_CACHE_TTL_MS = 60 * 60 * 1000;

const DATE_FORMAT = "YYYY-MM-DD";

const isValidDateParam = (value?: string) =>
    !!value && dayjs(value, DATE_FORMAT, true).isValid();

/**
 * Builds a parameterized PocketBase filter matching any of the given values for
 * a field, e.g. `(id={:v0} || id={:v1})`. Values are auto-escaped by pb.filter,
 * so this is safe for user-controlled input (unlike manual string escaping).
 */
const buildInFilter = (pb: PocketBase, field: string, values: string[]): string => {
    const params: Record<string, string> = {};
    const clauses = values.map((value, i) => {
        params[`v${i}`] = value;
        return `${field}={:v${i}}`;
    });
    return pb.filter(`(${clauses.join(" || ")})`, params);
};

export const resolveGymDate = (timezone: string, date?: string) => {
    const todayInGymTz = dayjs().tz(timezone).startOf("day");

    if (!isValidDateParam(date)) {
        return {
            selectedDay: todayInGymTz,
            today: todayInGymTz.format(DATE_FORMAT),
        };
    }

    const requestedDay = dayjs.tz(date, DATE_FORMAT, timezone).startOf("day");

    // Future dates are allowed up to a week ahead: they have no actual
    // readings, but the weekday trend curve can answer "what is a typical
    // Tuesday like?". Anything further out clamps to that week boundary.
    const maxPlannableDay = todayInGymTz.add(7, "day");
    if (requestedDay.isAfter(maxPlannableDay)) {
        return {
            selectedDay: maxPlannableDay,
            today: todayInGymTz.format(DATE_FORMAT),
        };
    }

    return {
        selectedDay: requestedDay,
        today: todayInGymTz.format(DATE_FORMAT),
    };
};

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

let trendsCache:
    | {
          data: Record<string, GymTrend[]>;
          expiresAt: number;
      }
    | null = null;
let trendsCachePromise: Promise<Record<string, GymTrend[]>> | null = null;

type PbRecord = Record<string, unknown>;

const mapGymMeta = (record: PbRecord): GymMeta => ({
    id: String(record.id),
    name: String(record.name ?? ""),
    timezone: String(record.timezone ?? "Australia/Perth"),
    address: String(record.address ?? ""),
    postcode: Number(record.postcode ?? 0),
    state: String(record.state ?? ""),
    areaSize: Number(record.area_size ?? 0),
    latitude: record.latitude == null ? null : Number(record.latitude),
    longitude: record.longitude == null ? null : Number(record.longitude),
    squatRacks: Number(record.Squat_Racks ?? 0),
});

const mapGym = (record: PbRecord, meta?: GymMeta | null): Gym => ({
    id: String(record.id),
    created: String(record.created),
    count: Number(record.count ?? 0),
    ratio: Number(record.ratio ?? 0),
    gymName: String(record.gym_name ?? record.name ?? ""),
    // Keep null as null: a missing percentage is unknown, not 0% (quiet).
    percentage:
        record.percentage == null || record.percentage === ""
            ? null
            : Number(record.percentage),
    gymId: String(record.gym_id ?? record.id),
    latitude: meta?.latitude,
    longitude: meta?.longitude,
    areaSize: meta?.areaSize ?? 0,
    state: meta?.state ?? "",
    timezone: meta?.timezone ?? "Australia/Perth",
    squatRacks: meta?.squatRacks ?? 0,
    postcode: meta?.postcode ?? 0,
    address: meta?.address ?? "",
});

/**
 * Gym rows change a few times a year, but the metadata lookup runs on every gym
 * page render (page, GymContent, stats and the JSON-LD all need it). Five
 * minutes of memory removes those repeats without risking stale addresses.
 */
const GYM_META_TTL_MS = 5 * 60 * 1000;
let gymMetaCache = readCache<GymMeta | null>(512);

const fetchGymMeta = (gymName: string) => gymMetaCache(gymName, GYM_META_TTL_MS, async () => {
    const pb = createPublicPb();
    const result = await pb.collection("Revo_Gyms").getList(1, 1, {
        filter: pb.filter("name={:name}", { name: gymName }), skipTotal: true,
    });

    return result.items[0] ? mapGymMeta(result.items[0]) : null;
});

export const getGymMeta = async (gymName: string): Promise<GymMeta | null> => {
    try {
        return await fetchGymMeta(gymName);
    } catch (error) {
        console.error(`Error fetching gym metadata for ${gymName}:`, error);
        return null;
    }
};

/**
 * The newest snapshot of every active gym, shared by every request.
 *
 * The scraper writes once every five minutes, so re-reading the same 83 rows on
 * every page view buys nothing but latency. A minute of cache is still fresher
 * than the scrape cadence, and it collapses a traffic spike into one query.
 */
const SNAPSHOT_TTL_MS = 60 * 1000;

type Snapshot = { timestamp: string; data: Gym[]; expiresAt?: number };

let snapshotCache: { value: Snapshot; expiresAt: number } | null = null;
let snapshotPromise: Promise<Snapshot> | null = null;

function mapSnapshot(latestTimestamp: string, latestRecords: PbRecord[], gyms: PbRecord[]): Snapshot {
    const gymMetaMap = new Map<string, GymMeta>();
    for (const record of gyms) {
        if (!movedTo(String(record.name ?? ""))) gymMetaMap.set(String(record.id), mapGymMeta(record));
    }

    const data: Gym[] = latestRecords
        .filter((record) => gymMetaMap.has(String(record.gym_id)))
        .map((record) => mapGym(record, gymMetaMap.get(String(record.gym_id))!))
        .filter((gym) => !movedTo(gym.gymName));

    if (!data.length) throw new Error("Snapshot has no active gyms");
    return { timestamp: latestTimestamp, data };
};

let bypassSnapshot = false;
async function fetchSnapshot(): Promise<Snapshot> {
    const source = process.env.POCKETBASE_URL ?? process.env.NEXT_PUBLIC_POCKETBASE_URL;
    // A custom PocketBase must never silently read another installation's snapshot.
    if (!bypassSnapshot && (process.env.TRACKER_API_URL || !source || source === "https://pb.dvcklab.work")) {
        try {
            const response = await fetch(`${trackerApi}/gyms/snapshot`, {
                cache: "no-store", signal: AbortSignal.timeout(1500),
            });
            if (response.ok) {
                const { timestamp, records, gyms, expiresAt } = await response.json();
                if (typeof timestamp === "string" && Number.isFinite(Date.parse(timestamp)) &&
                    Array.isArray(records) && records.every(r => r.created === timestamp) &&
                    (!snapshotCache || timestamp >= snapshotCache.value.timestamp)) {
                    const result = mapSnapshot(timestamp, records, gyms);
                    if (Number.isFinite(expiresAt)) result.expiresAt = expiresAt;
                    return result;
                }
            }
        } catch { /* Older deployments and outages use the direct read below. */ }
    }
    bypassSnapshot = false;
    const pb = createPublicPb();
    const counts = pb.collection("Revo_Gym_Count");
    const [records, gyms] = await Promise.all([
        counts.getList(1, 1, { sort: "-created", skipTotal: true, fields: "created" })
            .then(page => {
                const timestamp = page.items[0]?.created;
                if (!timestamp) throw new Error("No entries found in the database");
                return counts.getFullList<PbRecord>({
                    filter: pb.filter("created={:timestamp}", { timestamp }), batch: 200,
                });
            }),
        pb.collection("Revo_Gyms").getFullList({ filter: "active=true", batch: 200 }),
    ]);
    if (!records.length) throw new Error("Empty snapshot");
    return mapSnapshot(String(records[0].created), records, gyms);
}

const getLatestSnapshot = async (): Promise<Snapshot> => {
    const now = Date.now();
    if (snapshotCache && snapshotCache.expiresAt > now) {
        return snapshotCache.value;
    }

    // Share one in-flight fetch between concurrent requests.
    if (!snapshotPromise) {
        const pending: Promise<Snapshot> = fetchSnapshot()
            .then((value) => {
                if (snapshotPromise === pending) {
                    const deadline = Date.now() + SNAPSHOT_TTL_MS;
                    snapshotCache = { value, expiresAt: Math.min(value.expiresAt ?? deadline, deadline) };
                }
                return value;
            })
            .catch(error => {
                if (!snapshotCache) throw error;
                console.warn("Serving previous snapshot after read failure", error);
                snapshotCache.expiresAt = Date.now() + 10000;
                return snapshotCache.value;
            })
            .finally(() => {
                if (snapshotPromise === pending) snapshotPromise = null;
            });
        snapshotPromise = pending;
    }

    return snapshotPromise;
};

/** Minutes without a new reading before the site stops calling the numbers live. */
export const STALE_AFTER_MINUTES = Number(process.env.STALE_AFTER_MINUTES ?? 20);

const trackerApi = process.env.TRACKER_API_URL ?? "https://revotrackerapi.dvcklab.com";

export type UpstreamStatus = {
    /** False when the portal is unreachable or no longer serves the counter. */
    reachable: boolean;
    /** ISO timestamp of the last check, so the notice can be honest about it. */
    checkedAt: string;
};

export type DataFreshness = {
    /** Timestamp of the newest reading, as PocketBase stores it. */
    updatedAt: string | null;
    ageMinutes: number;
    stale: boolean;
    /** Only probed while stale — null the rest of the time. */
    upstream: UpstreamStatus | null;
};

const getUpstreamStatus = unstable_cache(async (): Promise<UpstreamStatus | null> => {
    try {
        const response = await fetch(`${trackerApi}/gyms/counter-status`, {
            signal: AbortSignal.timeout(800), cache: "no-store",
        });
        if (!response.ok) return null;
        const result = await response.json();
        return typeof result?.reachable === "boolean" && Date.now() - Date.parse(result.checkedAt) < 3600000
            ? result : null;
    } catch { return null; }
}, ["counter-health"], { revalidate: 60 });

/**
 * How old the newest reading is. A failed lookup reports fresh rather than
 * stale: a warning banner is worse than useless if it fires on every hiccup.
 */
export const getDataFreshness = async (): Promise<DataFreshness> => {
    try {
        const { timestamp } = await getLatestSnapshot();
        const age = readingAge(timestamp, STALE_AFTER_MINUTES);
        if (!age) return { updatedAt: null, ageMinutes: 0, stale: false, upstream: null };
        const { ageMinutes, stale } = age;
        return {
            updatedAt: timestamp,
            ageMinutes,
            stale,
            upstream: stale ? await getUpstreamStatus() : null,
        };
    } catch (error) {
        console.error("Could not determine data freshness:", error);
        return { updatedAt: null, ageMinutes: 0, stale: false, upstream: null };
    }
};

/**
 * Fetches the latest gym occupancy data.
 * Optionally filters by user preferences if a session exists and preferences are set.
 */
export const getGyms = async (
    gyms?: string[],
    sort: { key: string; direction: "asc" | "desc" } = {
        key: "percentage",
        direction: "desc",
    },
    showAll: boolean = false,
) => {
    try {
        const snapshot = await getLatestSnapshot();

        let latestData: Gym[] = gyms && gyms.length > 0
            ? snapshot.data.filter((gym) => gyms.includes(gym.gymName))
            : [...snapshot.data];

        // Apply user preferences filter
        if (!showAll) {
            const user = await getCurrentUser();
            const preferences = user?.gymPreferences ?? [];
            if (preferences.length > 0) {
                latestData = latestData.filter((g) => preferences.includes(g.gymName));
            }
        }

        const result: GymResponse = {
            fetchedAt: Date.now(),
            timestamp: snapshot.timestamp,
            data: sortGyms(latestData, sort),
        };
        return result;
    } catch (error) {
        const err = error as Error & { url?: string; status?: number; response?: unknown };
        console.error("Error fetching gym data:", {
            message: err?.message,
            url: err?.url,
            status: err?.status,
            response: err?.response,
        });
        throw error;
    }
};

async function dayRows(meta: GymMeta, date?: string, fields?: string) {
    const { selectedDay } = resolveGymDate(meta.timezone || "Australia/Perth", date);
    const pb = createPublicPb();
    const start = selectedDay.startOf("day").utc().format("YYYY-MM-DD HH:mm:ss[Z]");
    const end = selectedDay.endOf("day").utc().format("YYYY-MM-DD HH:mm:ss[Z]");
    return pb.collection("Revo_Gym_Count").getFullList<PbRecord>({
        filter: pb.filter("gym_id={:gymId} && created>={:start} && created<={:end}",
            { gymId: meta.id, start, end }),
        fields, sort: "created", batch: 500,
    });
}

export async function getGymStats(gymName: string, date?: string, gymMeta?: GymMeta | null) {
    const meta = gymMeta ?? await fetchGymMeta(gymName);
    if (!meta?.id) return [];
    return (await dayRows(meta, date)).map(record => ({ ...mapGym(record, meta), gymName }));
}

let chartCache = readCache<ChartReading[]>(256);
export async function getChartReadings(gymName: string, date: string, gymMeta: GymMeta | null) {
    const meta = gymMeta ?? await fetchGymMeta(gymName);
    if (!meta?.id) return [];
    const zone = meta.timezone || "Australia/Perth";
    const past = date < resolveGymDate(zone).today;
    const key = JSON.stringify([meta.id, date, zone, past ? "archive" : snapshotCache?.value.timestamp]);
    return chartCache(key, past ? 300000 : 30000, async () => {
        const rows = await dayRows(meta, date, "created,count");
        return chartReadings(rows.map(r => ({ created: String(r.created), count: Number(r.count ?? 0) })), zone);
    });
}

export const getGymLiveSnapshot = async (
    gymName: string,
    gymMeta?: GymMeta | null,
): Promise<Gym | null> => {
    try {
        const resolvedGymMeta = gymMeta ?? (await fetchGymMeta(gymName));

        if (!resolvedGymMeta?.id) {
            return null;
        }

        const snapshot = await getLatestSnapshot();
        return snapshot.data.find(gym => gym.gymId === resolvedGymMeta.id) ?? null;
    } catch (error) {
        console.error(`Error fetching live gym snapshot for ${gymName}:`, error);
        return null;
    }
};

export type TrendSlot = {
    time: string;
    average: number;
    sampleCount: number;
};

export type GymTrend = {
    dayOfWeek: number;
    slots: TrendSlot[];
};

/**
 * Fetches the trend data for all gyms from the API.
 */
export const getAllTrends = async (): Promise<Record<string, GymTrend[]>> => {
    try {
        const now = Date.now();
        if (trendsCache && trendsCache.expiresAt > now) {
            return trendsCache.data;
        }

        if (!trendsCachePromise) {
            trendsCachePromise = (async () => {
                const startedAt = performance.now();
                const response = await fetch("https://revotrackerapi.dvcklab.com/gyms/trends", {
                    signal: AbortSignal.timeout(8000),
                    cache: "no-store",
                });

                if (!response.ok) {
                    throw new Error(`Failed to fetch trends: ${response.statusText}`);
                }

                const json = await response.json();

                if (json.message !== "Success" || !json.data) {
                    throw new Error("Invalid trend data format");
                }

                trendsCache = {
                    data: json.data,
                    expiresAt: Date.now() + TRENDS_CACHE_TTL_MS,
                };

                console.log(`Fetched gym trends in ${performance.now() - startedAt}ms`);

                return json.data;
            })().finally(() => {
                trendsCachePromise = null;
            });
        }

        return await trendsCachePromise;
    } catch (error) {
        console.error("Error fetching all trends:", error);
        return {};
    }
}


/** Per-gym trend cache: the cache table only changes when trends regenerate. */
const gymTrendCache = new Map<string, { data: GymTrend[]; expiresAt: number }>();
const GYM_TREND_TTL_MS = 30 * 60 * 1000;

/**
 * Fetches trend data for a single gym.
 *
 * The all-gyms endpoint returns roughly 2.5 MB, which every gym page used to
 * download to read one gym's slice. The API exposes the same data per gym.
 */
const pendingTrends = new Map<string, Promise<GymTrend[]>>();
export const fetchGymTrends = async (gymId: string): Promise<GymTrend[]> => {
    const cached = gymTrendCache.get(gymId);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.data;
    }

    const pending = pendingTrends.get(gymId);
    if (pending) return pending;
    const request = loadGymTrends(gymId).finally(() => pendingTrends.delete(gymId));
    pendingTrends.set(gymId, request);
    return request;
};

async function loadGymTrends(gymId: string): Promise<GymTrend[]> {
    try {
        const response = await fetch(
            `${trackerApi}/gyms/trends/${encodeURIComponent(gymId)}`,
            { cache: "no-store", signal: AbortSignal.timeout(3500) },
        );

        if (!response.ok) {
            throw new Error(`Failed to fetch trends for ${gymId}: ${response.status}`);
        }

        const json = await response.json();
        if (json.message !== "Success" || !Array.isArray(json.data)) {
            throw new Error("Invalid trend data format");
        }

        gymTrendCache.set(gymId, {
            data: json.data as GymTrend[],
            expiresAt: Date.now() + GYM_TREND_TTL_MS,
        });

        return json.data as GymTrend[];
    } catch (error) {
        console.error(`Error fetching trend for gym ${gymId}:`, error);
        const previous = gymTrendCache.get(gymId);
        if (previous) previous.expiresAt = Date.now() + 30000;
        return previous?.data ?? [];
    }
}

export const getGymTrend = async (
    gymId: string,
    gymTimezone: string = "Australia/Perth",
    forDate?: string,
): Promise<TrendSlot[]> => {
    try {
        const gymTrends = await fetchGymTrends(gymId);

        if (!gymTrends.length) {
            console.warn(`No trend data found for gym ID: ${gymId}`);
            return [];
        }

        // A past day needs that weekday's average, not today's.
        const dayOfWeek = forDate
            ? dayjs(forDate, DATE_FORMAT, true).day()
            : dayjs().tz(gymTimezone).day();

        const dayTrend = gymTrends.find((trend) => trend.dayOfWeek === dayOfWeek);

        return dayTrend?.slots || [];
    } catch (error) {
        console.error(`Error fetching trend for gym ${gymId}:`, error);
        return [];
    }
}

export type GymDetails = {
    address: string;
    postcode: number;
    state: string;
    areaSize: number;
    timezone: string;
};

/**
 * Fetches detailed information for a specific gym.
 */
export const getGymDetails = async (gymName: string): Promise<GymDetails | null> => {
    try {
        const result = await fetchGymMeta(gymName);

        if (!result) {
            return null;
        }

        return {
            address: result.address,
            postcode: result.postcode,
            state: result.state,
            areaSize: result.areaSize,
            timezone: result.timezone,
        };
    } catch (error) {
        console.error(`Error fetching gym details for ${gymName}:`, error);
        return null;
    }
}

export const getGymDateMeta = async (gymName: string, date?: string) => {
    try {
        const gymMeta = await fetchGymMeta(gymName);
        const timezone = gymMeta?.timezone || "Australia/Perth";
        const { selectedDay, today } = resolveGymDate(timezone, date);

        return {
            timezone,
            selectedDate: selectedDay.format(DATE_FORMAT),
            todayDate: today,
            isToday: selectedDay.format(DATE_FORMAT) === today,
        };
    } catch (error) {
        console.error(`Error fetching date metadata for ${gymName}:`, error);

        const timezone = "Australia/Perth";
        const today = dayjs().tz(timezone).format(DATE_FORMAT);

        return {
            timezone,
            selectedDate: today,
            todayDate: today,
            isToday: true,
        };
    }
};

export type NearbyGym = {
    gymName: string;
    percentage: number;
    distanceKm: number;
    state: string;
};

/**
 * Fetches nearby gyms that are less crowded than the current gym.
 */
export const getNearbyGyms = async (
    gymName: string,
    radiusKm: number = 20,
    maxResults: number = 5
): Promise<NearbyGym[]> => {
    try {
        const refMeta = await fetchGymMeta(gymName);
        if (!refMeta) return [];

        let refLat = refMeta.latitude;
        let refLng = refMeta.longitude;

        if (!refLat || !refLng) {
            const coords = getPostcodeCoordinates(refMeta.postcode);
            if (!coords) {
                console.warn(`No coordinates found for postcode: ${refMeta.postcode}`);
                return [];
            }
            refLat = coords.lat;
            refLng = coords.lng;
        }

        const nearbyGyms: NearbyGym[] = [];
        for (const meta of (await getLatestSnapshot()).data) {
            if (meta.gymId === refMeta.id) continue;
            let gymLat = meta.latitude;
            let gymLng = meta.longitude;

            if (!gymLat || !gymLng) {
                const coords = getPostcodeCoordinates(meta.postcode);
                if (!coords) continue;
                gymLat = coords.lat;
                gymLng = coords.lng;
            }

            const distance = calculateDistance(refLat, refLng, gymLat, gymLng);

            if (distance <= radiusKm) {
                nearbyGyms.push({
                    gymName: meta.gymName,
                    percentage: meta.percentage ?? 0,
                    distanceKm: Math.round(distance * 10) / 10,
                    state: meta.state,
                });
            }
        }

        nearbyGyms.sort((a, b) => {
            if (a.percentage !== b.percentage) {
                return a.percentage - b.percentage;
            }
            return a.distanceKm - b.distanceKm;
        });

        return nearbyGyms.slice(0, maxResults);
    } catch (error) {
        console.error(`Error fetching nearby gyms for ${gymName}:`, error);
        return [];
    }
};

export const getCachedNearbyGyms = async (
    gymName: string,
    radiusKm: number = 20,
    maxResults: number = 5,
): Promise<NearbyGym[]> => {
    const cachedFetcher = unstable_cache(
        async () => getNearbyGyms(gymName, radiusKm, maxResults),
        [`nearby-gyms:v2:${gymName}:${radiusKm}:${maxResults}`],
        { revalidate: 60 },
    );

    return cachedFetcher();
};

/**
 * Fetches nearby gyms based on a postcode instead of a gym name.
 */
export const getNearbyGymsByPostcode = async (
    postcode: number,
    radiusKm: number = 20,
    maxResults: number = 5
): Promise<NearbyGym[]> => {
    try {
        const coords = getPostcodeCoordinates(postcode);
        if (!coords) {
            console.warn(`No coordinates found for postcode: ${postcode}`);
            return [];
        }

        const refLat = coords.lat;
        const refLng = coords.lng;

        const nearbyGyms: NearbyGym[] = [];
        for (const meta of (await getLatestSnapshot()).data) {
            let gymLat = meta.latitude;
            let gymLng = meta.longitude;

            if (!gymLat || !gymLng) {
                const gymCoords = getPostcodeCoordinates(meta.postcode);
                if (!gymCoords) continue;
                gymLat = gymCoords.lat;
                gymLng = gymCoords.lng;
            }

            const distance = calculateDistance(refLat, refLng, gymLat, gymLng);

            if (distance <= radiusKm) {
                nearbyGyms.push({
                    gymName: meta.gymName,
                    percentage: meta.percentage ?? 0,
                    distanceKm: Math.round(distance * 10) / 10,
                    state: meta.state,
                });
            }
        }

        nearbyGyms.sort((a, b) => {
            if (a.percentage !== b.percentage) {
                return a.percentage - b.percentage;
            }
            return a.distanceKm - b.distanceKm;
        });

        return nearbyGyms.slice(0, maxResults);
    } catch (error) {
        console.error(`Error fetching nearby gyms for postcode ${postcode}:`, error);
        return [];
    }
};

/**
 * Drops every in-process data cache so the next render reads PocketBase again.
 *
 * The manual refresh button needs this: the snapshot is cached for 60 seconds,
 * so a refresh inside that window would re-render the identical numbers and
 * look broken. Trend and gym-metadata caches are cleared with it so a refresh
 * after a scraper run shows the new samples rather than an hour-old slot list.
 */
export const clearDataCaches = (): void => {
    snapshotCache = null;
    snapshotPromise = null;
    bypassSnapshot = true;
    gymMetaCache = readCache<GymMeta | null>(512);
    chartCache = readCache<ChartReading[]>(256);
    gymTrendCache.clear();
};

export async function replayRollup() {
    try {
        const response = await fetch(`${trackerApi}/gyms/replay`, {
            next: { revalidate: 60 }, signal: AbortSignal.timeout(2000),
        });
        return response.ok ? await response.json() : null;
    } catch { return null; }
}

export async function replayHistory(ids: string[], end: string, zone: string, rollup: Parameters<typeof hoursFor>[0]) {
    const local = dayjs.utc(end).tz(zone);
    const day = local.format("YYYY-MM-DD");
    const full = hoursFor(rollup, ids, local.valueOf(), day, local.hour());
    if (full) return full;
    // If only the newest hour is missing, read just that hour. A DST change
    // can split a repeated hour, so use the full wall-time fallback that day.
    const previous = dayjs.utc(end).subtract(1, "hour").tz(zone);
    if (local.hour() > 0 && previous.utcOffset() === local.startOf("day").utcOffset()
        && previous.utcOffset() === local.utcOffset() && rollup && rollup.until < local.valueOf()) {
        const prefix = hoursFor(rollup, ids, previous.valueOf(), day, local.hour() - 1);
        if (prefix) {
            const tail = await rawReplayHistory(ids, end, zone, true);
            return prefix.map((series, i) => [...series, tail[i][local.hour() - 1]]);
        }
    }
    return rawReplayHistory(ids, end, zone, false);
}

// Only completed local hours are cached. The current reading comes from the snapshot.
const rawReplayHistory = unstable_cache(async (ids: string[], end: string, zone: string, lastHour: boolean) => {
    const pb = createPublicPb();
    const until = dayjs.utc(end).tz(zone);
    const start = lastHour ? until.subtract(1, "hour") : until.startOf("day");
    const hours = until.hour();
    const buckets = ids.map(() => Array.from({length: hours}, () => ({
        count: 0, samples: 0, percentage: 0, percentages: 0,
    })));
    if (hours && ids.length) {
        const rows = await pb.collection("Revo_Gym_Count").getFullList<{
            gym_id: string; created: string; count: number; percentage: number | null
        }>({
            fields: "gym_id,created,count,percentage",
            filter: buildInFilter(pb, "gym_id", ids) + pb.filter(" && created>={:start} && created<{:end}", {
                start: start.utc().format("YYYY-MM-DD HH:mm:ss[Z]"), end,
            }),
            batch: 1000,
        });
        const indices = new Map(ids.map((id, index) => [id, index]));
        // Bucket by wall time so the spring DST gap stays empty and repeated hours merge.
        const clock = new Intl.DateTimeFormat("en-GB", {timeZone:zone,hour:"2-digit",hourCycle:"h23"});
        for (const row of rows) {
            const index = indices.get(row.gym_id);
            if (index === undefined) continue;
            const bucket = buckets[index][Number(clock.format(dayjs.utc(row.created).valueOf()))];
            if (!bucket || row.count == null) continue;
            bucket.count += Number(row.count);
            bucket.samples++;
            if (row.percentage != null) {
                bucket.percentage += Number(row.percentage);
                bucket.percentages++;
            }
        }
    }
    return buckets.map(series => series.map(b => b.samples ? {
        count: Math.round(b.count / b.samples),
        percentage: b.percentages ? b.percentage / b.percentages : null,
    } : null));
}, ["state-replay"], {revalidate: 300});
