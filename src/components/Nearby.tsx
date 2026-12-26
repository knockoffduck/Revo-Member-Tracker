import { Card, CardContent, CardHeader, CardTitle } from "./Card";
import { MapPin } from "lucide-solid";

import CrowdLevelBadge from "./CrowdLevelBadge";
type NearbyGym = { gymName: string; percentage: number; distanceKm: number };
export default function Nearby({ nearbyGyms }: { nearbyGyms: NearbyGym[] }) {
  if (nearbyGyms.length === 0) {
    return null;
  }

  return (
    <Card class="mt-4">
      <CardHeader class="px-6 pt-6 pb-3">
        <CardTitle class="text-lg flex items-center gap-2">
          <MapPin class="h-5 w-5 text-muted-foreground" />
          Less Crowded Nearby
        </CardTitle>
      </CardHeader>
      <CardContent class="px-6 pb-6 pt-0">
        <div class="space-y-3">
          {nearbyGyms.map((gym: NearbyGym) => (
            <a
              href={`/gyms/${encodeURIComponent(gym.gymName)}`}
              data-astro-prefetch="hover"
              class="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
            >
              <div class="flex flex-col gap-1">
                <span class="font-medium">{gym.gymName}</span>
                <span class="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin class="h-3 w-3" />
                  {gym.distanceKm} km away
                </span>
              </div>
              <div class="flex items-center gap-2">
                <CrowdLevelBadge percentage={gym.percentage} />
              </div>
            </a>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
