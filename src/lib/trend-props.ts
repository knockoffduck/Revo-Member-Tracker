import type { GymTrend, TrendSlot } from "./fetchData";

/** Compact wire format for the gym detail island's trend slots. */
export type CompactGymTrend = [
  dayOfWeek: number,
  standardTimes: boolean,
  slots: (string | number)[],
];

function slotTime(index: number) {
  const minutes = index * 15;
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}

export function compactGymTrends(trends: GymTrend[]): CompactGymTrend[] {
  return trends.map((trend) => {
    const standardTimes = trend.slots.every(
      (slot, index) => slot.time === slotTime(index),
    );
    const slots: (string | number)[] = [];
    for (const slot of trend.slots) {
      if (!standardTimes) slots.push(slot.time);
      slots.push(slot.average, slot.sampleCount);
    }
    return [trend.dayOfWeek, standardTimes, slots];
  });
}

export function expandGymTrends(trends: CompactGymTrend[]): GymTrend[] {
  return trends.map(([dayOfWeek, standardTimes, flat]) => {
    const slots: TrendSlot[] = [];
    const step = standardTimes ? 2 : 3;
    for (let index = 0; index < flat.length; index += step) {
      slots.push({
        time: standardTimes
          ? slotTime(index / step)
          : (flat[index] as string),
        average: flat[standardTimes ? index : index + 1] as number,
        sampleCount: flat[standardTimes ? index + 1 : index + 2] as number,
      });
    }
    return { dayOfWeek, slots };
  });
}
