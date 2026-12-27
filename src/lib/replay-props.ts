import type { ReplayPin } from "./replay-map";

/**
 * Wire format for the Replay island's initial props. Positional arrays and a
 * flat count/percentage series cut the serialized island payload roughly in
 * half. Display percentages are whole numbers; only values whose rounded
 * whole would cross a quiet/moderate/busy boundary keep decimals.
 */
export type CompactReplayPin = [
  lat: number,
  lng: number,
  id: string,
  name: string,
  state: string,
  time: string,
  date: string,
  zone: string,
  closed: boolean,
  series: (number | null)[],
];

function compactPercentage(value: number | null): number | null {
  if (value == null) return null;
  const whole = Math.round(value);
  const crossesThreshold =
    (value < 30 && whole >= 30) || (value > 70 && whole <= 70);
  if (!crossesThreshold) return whole;
  const twoDecimals = Math.round(value * 100) / 100;
  const stillCrosses =
    (value < 30 && twoDecimals >= 30) || (value > 70 && twoDecimals <= 70);
  return stillCrosses ? value : twoDecimals;
}

export function compactReplayPins(pins: ReplayPin[]): CompactReplayPin[] {
  return pins.map((pin) => {
    const series: (number | null)[] = [];
    for (const slot of pin.series) {
      if (slot === null) {
        series.push(null, null);
      } else {
        series.push(slot.count, compactPercentage(slot.percentage));
      }
    }
    return [
      pin.lat,
      pin.lng,
      pin.id,
      pin.name,
      pin.state,
      pin.time,
      pin.date,
      pin.zone,
      pin.closed,
      series,
    ];
  });
}

export function expandReplayPins(pins: CompactReplayPin[]): ReplayPin[] {
  return pins.map(([lat, lng, id, name, state, time, date, zone, closed, flat]) => {
    const series: ReplayPin["series"] = [];
    for (let index = 0; index < flat.length; index += 2) {
      const count = flat[index];
      const percentage = flat[index + 1] ?? null;
      series.push(
        count === null && percentage === null
          ? null
          : { count: count ?? 0, percentage },
      );
    }
    return { lat, lng, id, name, state, time, date, zone, closed, series };
  });
}
