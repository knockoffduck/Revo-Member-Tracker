import type { Gym } from "../app/gyms/_types";
import type { ChartReading, GymTrend } from "./fetchData";
import { movedTo } from "./revo-location";
import { getPostcodeCoordinates } from "./postcodeData";
import { gymAccess } from "./gym-hours";
import { location } from "./replay-location";
import type { ReplayPin } from "./replay-map";
import { safeTimeZone } from "./timezone";
import { dateTimeFormat } from "./intl-cache";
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

function envMs(name: string, fallback: number, max: number) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(0, Math.floor(value)));
}

const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 15_000;
const STALE_WARN_INTERVAL_MS = 30_000;
const STALE_WAIT_MS = 50;

type CacheEntry<T> = {
  value: T;
  at: number;
  failures: number;
  nextAttemptAt: number;
  lastError: unknown;
  warnedAt: number;
};


// Process-local TTL cache with single-flight refresh, bounded size and
// stale-while-revalidate: an expired entry within the stale window is served
// immediately while one background refresh runs with exponential backoff.
class TtlCache<T> {
  private entries = new Map<string, CacheEntry<T>>();
  private inflight = new Map<string, Promise<T>>();
  private generation = 0;

  constructor(
    private readonly options: {
      limit: number;
      ttl: () => number;
      stale: () => number;
      label: string;
    },
  ) {}

  private warnStale(key: string, error: unknown) {
    const entry = this.entries.get(key);
    if (!entry) return;
    const now = Date.now();
    if (now - entry.warnedAt < STALE_WARN_INTERVAL_MS) return;
    entry.warnedAt = now;
    const ageSeconds = Math.max(0, Math.round((now - entry.at) / 1000));
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(
      `[data] ${this.options.label} ${key.slice(0, 80)} refresh failed (${reason}); serving cached data ${ageSeconds}s old`,
    );
  }

  private start(key: string, load: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const generation = this.generation;
    const promise = (async () => {
      try {
        const value = await load();
        if (generation !== this.generation) return value;
        const now = Date.now();
        const entry = this.entries.get(key);
        if (entry) {
          entry.value = value;
          entry.at = now;
          entry.failures = 0;
          entry.nextAttemptAt = 0;
          entry.lastError = undefined;
          entry.warnedAt = 0;
          this.entries.delete(key);
          this.entries.set(key, entry);
        } else {
          this.entries.set(key, {
            value,
            at: now,
            failures: 0,
            nextAttemptAt: 0,
            lastError: undefined,
            warnedAt: 0,
          });
          while (this.entries.size > this.options.limit) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined) break;
            this.entries.delete(oldest);
          }
        }
        return value;
      } catch (error) {
        if (generation === this.generation) {
          const entry = this.entries.get(key);
          if (entry) {
            if (!(error instanceof DataServiceError) || error.status >= 500) {
              entry.failures += 1;
              entry.nextAttemptAt =
                Date.now() +
                Math.min(
                  BACKOFF_MAX_MS,
                  BACKOFF_BASE_MS * 2 ** Math.min(entry.failures - 1, 8),
                );
              entry.lastError = error;
            } else {
              // A 4xx means the cached value no longer applies (bad id/date).
              this.entries.delete(key);
            }
          }
        }
        throw error;
      }
    })();
    this.inflight.set(key, promise);
    const clear = () => {
      if (this.inflight.get(key) === promise) this.inflight.delete(key);
    };
    promise.then(clear, clear);
    return promise;
  }

  async get(key: string, load: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const ttl = this.options.ttl();
    const staleWindow = Math.max(ttl, this.options.stale());
    const entry = this.entries.get(key);
    if (entry) {
      const age = now - entry.at;
      if (age <= ttl) return entry.value;
      if (age <= staleWindow) {
        const generation = this.generation;
        if (now >= entry.nextAttemptAt) {
          const refresh = this.start(key, load);
          const outcome = await Promise.race([
            refresh.then(
              (value) => ({ value }),
              (error) => ({ error }),
            ),
            (() => {
              const { promise, resolve } = Promise.withResolvers<{
                timeout: true;
              }>();
              setTimeout(() => resolve({ timeout: true }), STALE_WAIT_MS);
              return promise;
            })(),
          ]);
          if ("error" in outcome) {
            if (
              outcome.error instanceof DataServiceError &&
              outcome.error.status < 500
            )
              throw outcome.error;
            this.warnStale(key, outcome.error);
          } else if ("value" in outcome) {
            return outcome.value;
          }
          if (
            this.generation !== generation ||
            this.entries.get(key) !== entry
          ) {
            return this.start(key, load);
          }
        }
        return entry.value;
      }
      if (now < entry.nextAttemptAt && entry.lastError !== undefined)
        throw entry.lastError;
    }
    return this.start(key, load);
  }

  clear() {
    this.generation += 1;
    this.entries.clear();
    this.inflight.clear();
  }
}

type CounterStatus = { reachable: boolean; checkedAt?: string } | null;

type SnapshotPayload = {
  timestamp: string;
  hours: Raw["hours"];
  data: Gym[];
  version: number;
  counter: CounterStatus;
};

export type SnapshotResult = {
  data: Gym[];
  timestamp: string;
  hours: Raw["hours"];
  fetchedAt: number;
  freshness: {
    stale: boolean;
    ageMinutes: number;
    updatedAt: string;
    upstream: CounterStatus;
  };
};

const snapshotCache = new TtlCache<SnapshotPayload>({
  limit: 1,
  ttl: () => envMs("SNAPSHOT_CACHE_TTL_MS", 10_000, 300_000),
  stale: () => envMs("SNAPSHOT_STALE_MS", 30_000, 120_000),
  label: "snapshot",
});
const detailCache = new TtlCache<{
  rows: ChartReading[];
  trends: GymTrend[];
}>({
  limit: 256,
  ttl: () => envMs("DETAIL_CACHE_TTL_MS", 30_000, 300_000),
  stale: () => envMs("DETAIL_STALE_MS", 60_000, 120_000),
  label: "detail",
});

let snapshotVersion = 0;
const snapshotVersions = new WeakMap<object, number>();
const pinsCache = new Map<string, ReplayPin[]>();
const PINS_CACHE_LIMIT = 8;

async function loadSnapshot(): Promise<SnapshotPayload> {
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
      const suburb = getPostcodeCoordinates(g.postcode)?.suburb ?? "";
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
          suburb,
          state: g.state,
          latitude: g.latitude,
          longitude: g.longitude,
          timezone: g.timezone || "Australia/Perth",
        },
      ];
    })
    .sort((a, b) => a.gymName.localeCompare(b.gymName));
  return { timestamp, hours, data, version: ++snapshotVersion, counter };
}

export async function snapshot(): Promise<SnapshotResult> {
  const payload = await snapshotCache.get("snapshot", loadSnapshot);
  const fetchedAt = Date.now();
  const ageMinutes = Math.max(
    0,
    Math.floor((fetchedAt - Date.parse(payload.timestamp)) / 60000),
  );
  const result: SnapshotResult = {
    data: payload.data,
    timestamp: payload.timestamp,
    hours: payload.hours,
    fetchedAt,
    freshness: {
      stale: ageMinutes >= 20,
      ageMinutes,
      updatedAt: payload.timestamp,
      upstream: payload.counter,
    },
  };
  snapshotVersions.set(result, payload.version);
  return result;
}

function computePins(s: SnapshotResult): ReplayPin[] {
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
      const date = dateTimeFormat("en-AU", {
        timeZone,
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const hour = Number(
        dateTimeFormat("en-GB", {
          timeZone,
          hourCycle: "h23",
          hour: "2-digit",
        }).format(stamp),
      );
      const time = dateTimeFormat("en-AU", {
        timeZone,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(stamp);
      const zone =
        dateTimeFormat("en-AU", { timeZone, timeZoneName: "short" })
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

export function pins(s: SnapshotResult): ReplayPin[] {
  const version = snapshotVersions.get(s);
  if (version === undefined) return computePins(s);
  // Output only varies by payload version and the UTC minute of fetchedAt
  // (all local dates/hours change on whole-minute boundaries).
  const key = version + ":" + Math.floor(s.fetchedAt / 60000);
  const cached = pinsCache.get(key);
  if (cached) return cached;
  const result = computePins(s);
  if (pinsCache.size >= PINS_CACHE_LIMIT) {
    const oldest = pinsCache.keys().next().value;
    if (oldest !== undefined) pinsCache.delete(oldest);
  }
  pinsCache.set(key, result);
  return result;
}

export const detail = (id: string, date: string) =>
  detailCache.get(JSON.stringify([id, date]), () =>
    get<{ rows: ChartReading[]; trends: GymTrend[] }>(
      "/gyms/" + encodeURIComponent(id) + "/" + date,
    ),
  );

export function clearDataCaches() {
  snapshotCache.clear();
  detailCache.clear();
  pinsCache.clear();
}
