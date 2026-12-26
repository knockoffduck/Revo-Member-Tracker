import { calculateDistance } from "./geo";
import type { Gym } from "@/app/gyms/_types";

export type Position = { lat: number; lng: number };
export type ReplayPin = Position & {
  id: string;
  name: string;
  state: string;
  closed: boolean;
  series: ({ count: number; percentage: number | null } | null)[];
  time: string;
  date: string;
  zone: string;
};

const capitals: Record<string, [string, number, number]> = {
  WA: ["Perth", -31.95, 115.86],
  SA: ["Adelaide", -34.93, 138.6],
  VIC: ["Melbourne", -37.81, 144.96],
  NSW: ["Sydney", -33.87, 151.21],
  QLD: ["Brisbane", -27.47, 153.03],
  TAS: ["Hobart", -42.88, 147.33],
  ACT: ["Canberra", -35.28, 149.13],
  NT: ["Darwin", -12.46, 130.84],
};

// Keep regional outliers available without zooming the city view out to statewide scale.
export function mainCluster<T extends Position>(state: string, gyms: T[]) {
  const capital = capitals[state];
  const near = (lat: number, lng: number) =>
    gyms.filter((g) => calculateDistance(lat, lng, g.lat, g.lng) <= 38);
  const metro = capital ? near(capital[1], capital[2]) : [];
  const densest = gyms.reduce((best, g) => {
    const group = near(g.lat, g.lng);
    return group.length > best.length ? group : best;
  }, metro);
  return {
    city: metro.some((g) => densest.includes(g)) ? capital?.[0] : undefined,
    points: densest,
  };
}
