import type { GymTrend, TrendSlot } from "./fetchData";

/** Compact wire format for the gym detail island's trend slots. */
export type CompactGymTrend = [
  dayOfWeek: number,
  slots: (string | number)[],
];

export function compactGymTrends(trends: GymTrend[]): CompactGymTrend[] {
  return trends.map((trend) => {
    const slots: (string | number)[] = [];
    for (const slot of trend.slots) {
      slots.push(slot.time, slot.average, slot.sampleCount);
    }
    return [trend.dayOfWeek, slots];
  });
}

export function expandGymTrends(trends: CompactGymTrend[]): GymTrend[] {
  return trends.map(([dayOfWeek, flat]) => {
    const slots: TrendSlot[] = [];
    for (let index = 0; index < flat.length; index += 3) {
      slots.push({
        time: flat[index] as string,
        average: flat[index + 1] as number,
        sampleCount: flat[index + 2] as number,
      });
    }
    return { dayOfWeek, slots };
  });
}
