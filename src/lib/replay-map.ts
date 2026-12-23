import { calculateDistance, getPostcodeCoordinates } from "./postcodeData";
import coordinates from "./club-coordinates.json";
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

// GeoCoordinates from the official club pages (12 Dec 2026). Some database
// locations have zero coordinates or share the coordinates of the old club.
export function location(
  g: Pick<Gym, "gymName" | "latitude" | "longitude" | "postcode">,
): Position | undefined {
  const site = coordinates[g.gymName as keyof typeof coordinates];
  if (site) return { lat: site[0], lng: site[1] };
  if (g.latitude && g.longitude) return { lat: g.latitude, lng: g.longitude };
  const postcode = getPostcodeCoordinates(g.postcode);
  if (postcode) return { lat: postcode.lat, lng: postcode.lng };
}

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
