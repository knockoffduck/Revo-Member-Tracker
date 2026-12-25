import type { ChartReading } from "./fetchData";
import type { TrendSlot } from "./fetchData";

const SLOT_MINUTES = 15;
const SLOTS_PER_DAY = (24 * 60) / SLOT_MINUTES;

export type Point = {
  key: string;
  at: string;
  count: number | null;
  average: number | null;
};

/**
 * Axis stops on round numbers so the grid reads as scale, not decoration.
 * Steps come from 1/2/2.5/4/5/10 x a power of ten; the smallest step that
 * needs no more than five intervals wins, and the axis tops out exactly on
 * the last step (so 160 reads 0/40/80/120/160 rather than 0/55/160).
 */
export function buildScale(values: Array<number | null | undefined>) {
  const numbers = values.filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  const max = numbers.length ? Math.max(...numbers) : 0;

  if (max <= 0) {
    return { max: 10, ticks: [0, 5, 10] };
  }

  const magnitude = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  const baseSteps = [1, 2, 2.5, 4, 5, 10];
  const candidates = [
    ...baseSteps.map((step) => step * (magnitude / 10)),
    ...baseSteps.map((step) => step * magnitude),
    ...baseSteps.map((step) => step * magnitude * 10),
  ]
    .filter((step) => step > 0 && (max <= 20 ? Number.isInteger(step) : true))
    .sort((a, b) => a - b);

  let step = candidates[candidates.length - 1];
  for (const candidate of candidates) {
    if (Math.ceil(max / candidate) <= 5) {
      step = candidate;
      break;
    }
  }

  const intervals = Math.max(2, Math.ceil(max / step));
  const ticks = Array.from({ length: intervals + 1 }, (_, index) =>
    Number((index * step).toFixed(2)),
  );

  return { max: ticks[ticks.length - 1], ticks };
}

function slotKey(hour: number, minute: number) {
  return `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
}

/**
 * A 96-slot day (15 minute resolution, matching the trend cache). Current
 * readings land in the slot they were taken in; anything the scraper missed
 * stays null so the line only claims what was actually recorded.
 */
export function buildTimeline(
  currentData: ChartReading[],
  trendData: TrendSlot[] = [],
): Point[] {
  const currentBySlot = new Map<string, { count: number; sampledAt: number }>();
  for (const record of currentData) {
    const date = new Date(record.created);
    const sampledAt = date.getTime();
    if (!Number.isFinite(sampledAt)) continue;
    const hour = date.getUTCHours();
    const minute = date.getUTCMinutes() - (date.getUTCMinutes() % SLOT_MINUTES);
    const key = slotKey(hour, minute);
    const existing = currentBySlot.get(key);
    // The freshest reading wins even when the input is not pre-sorted.
    if (!existing || sampledAt >= existing.sampledAt) {
      currentBySlot.set(key, { count: record.count, sampledAt });
    }
  }

  const trendBySlot = new Map<string, number>();
  for (const slot of trendData) {
    trendBySlot.set(slot.time, slot.average);
  }

  const base = new Date(0);

  const timeline: Point[] = [];
  for (let index = 0; index < SLOTS_PER_DAY; index += 1) {
    const hour = Math.floor((index * SLOT_MINUTES) / 60);
    const minute = (index * SLOT_MINUTES) % 60;
    const key = slotKey(hour, minute);

    const at = new Date(base);
    at.setUTCHours(hour, minute, 0, 0);

    timeline.push({
      key,
      at: at.toISOString(),
      count: currentBySlot.get(key)?.count ?? null,
      average: trendBySlot.get(key) ?? null,
    });
  }

  return timeline;
}
