import type { ReplayPin } from "./replay-map";

export type History = Record<string, ReplayPin["series"]>;
type Rollup = { until: number; data: Record<string, Record<string, [number, number | null]>> };

export function hoursFor(rollup: Rollup | null, ids: string[], end: number, day: string, hours: number) {
    if (!rollup?.data || !Number.isFinite(rollup.until) || rollup.until < end ||
        rollup.until - end > 3600000) return null;
    return ids.map(id => Array.from({ length: hours }, (_, hour) => {
        const value = rollup.data[id]?.[day + "T" + String(hour).padStart(2, "0")];
        return value ? { count: value[0], percentage: value[1] } : null;
    }));
}
