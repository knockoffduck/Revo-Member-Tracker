import OfficialGymLink from "./OfficialGymLink";
import { Card, CardContent } from "./Card";

import { MapPin, Ruler, ExternalLink } from "lucide-solid";
type GymDetails = { address: string; areaSize: number };

interface GymInfoCardProps {
  gymName: string;
  details: GymDetails;
}

export default function GymInfoCard({ gymName, details }: GymInfoCardProps) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(details.address)}`;

  return (
    <Card class="border-border/60 bg-card/60 shadow-none">
      <CardContent class="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-col gap-3">
          <div class="flex items-start gap-2 text-muted-foreground">
            <MapPin class="mt-0.5 h-4 w-4 shrink-0" />
            <span class="text-sm leading-6">{details.address}</span>
          </div>
          <div class="flex items-center gap-2 text-muted-foreground">
            <Ruler class="h-4 w-4 shrink-0" />
            <span class="text-sm">
              Gym size {details.areaSize.toLocaleString()} m²
            </span>
          </div>
        </div>

        <div class="flex shrink-0 flex-col items-center gap-2 lg:flex-row lg:gap-5">
          <OfficialGymLink gymName={gymName} />
          <a
            class="inline-flex items-center justify-center border rounded-md h-10 px-4 text-sm"
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get Directions
            <ExternalLink class="ml-2 h-4 w-4" />
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
