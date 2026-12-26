import type { ReplayPin } from "./replay-map";

/**
 * Wire format for the Replay island's initial props. Positional arrays and a
 * flat count/percentage series cut the serialized island payload roughly in
 * half without changing any values the client renders.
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

export function compactReplayPins(pins: ReplayPin[]): CompactReplayPin[] {
  return pins.map((pin) => {
    const series: (number | null)[] = [];
    for (const slot of pin.series) {
      if (slot === null) {
        series.push(null, null);
      } else {
        series.push(slot.count, slot.percentage);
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
