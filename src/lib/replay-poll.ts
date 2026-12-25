import type { DataFreshness } from "./fetchData";
import type { ReplayPin } from "./replay-map";

export type ReplayClock = { time: string; date: string; zone: string };

export type CompactReplayPin = [
  id: string,
  closed: boolean,
  slots: number,
  count: number | null,
  percentage: number | null,
  clock: number,
];

export type CompactReplayPayload = {
  all: CompactReplayPin[];
  clocks: ReplayClock[];
  freshness: DataFreshness;
};

/**
 * Merge a compact /live.json?replay&current=1 poll into existing pins.
 * Returns null when the payload references a pin we have never seen, so the
 * caller can fall back to a full replay fetch.
 */
export function mergeReplayPins(
  existing: ReplayPin[],
  payload: Pick<CompactReplayPayload, "all" | "clocks">,
): ReplayPin[] | null {
  const byId = new Map(existing.map((pin) => [pin.id, pin]));
  const merged: ReplayPin[] = [];
  for (const [id, closed, rawSlots, count, percentage, clockIndex] of payload.all) {
    const pin = byId.get(id);
    if (!pin) return null;
    const clock = payload.clocks[clockIndex];
    if (!clock) return null;
    const current =
      count == null && percentage == null
        ? null
        : { count: count ?? 0, percentage };
    const series = pin.series.slice();
    const slots = Math.max(1, rawSlots);
    if (slots === series.length) {
      series[slots - 1] = current;
    } else if (slots > series.length) {
      while (series.length < slots - 1) series.push(null);
      series.push(current);
    } else {
      series.length = Math.max(0, slots - 1);
      series.push(current);
    }
    merged.push({
      ...pin,
      closed,
      time: clock.time,
      date: clock.date,
      zone: clock.zone,
      series,
    });
  }
  return merged;
}
