import type { GymTrend } from "./fetchData";

// Keep the actual time key for sparse days and preserve fractional averages.
export type CompactTrend = [day: number, slots: [time: string, average: number, samples: number][]];

export function packTrends(days: GymTrend[]): CompactTrend[] {
    return days.map(day => [day.dayOfWeek, day.slots.map(s => [s.time, s.average, s.sampleCount])]);
}

export function unpackTrends(days: CompactTrend[]): GymTrend[] {
    return days.map(([dayOfWeek, readings]) => ({
        dayOfWeek,
        slots: readings.map(([time, average, sampleCount]) => ({ time, average, sampleCount })),
    }));
}
