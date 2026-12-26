import { getPostcodeCoordinates } from "./postcodeData";
import coordinates from "./club-coordinates.json";
import type { Gym } from "@/app/gyms/_types";
import type { Position } from "./replay-map";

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

