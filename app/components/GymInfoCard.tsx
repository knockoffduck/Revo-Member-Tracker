import OfficialGymLink from "./OfficialGymLink";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MapPin, Ruler, ExternalLink } from "lucide-react";
import type { GymDetails } from "@/lib/fetchData";

interface GymInfoCardProps {
    gymName: string;
    details: GymDetails;
}

export default function GymInfoCard({ gymName, details }: GymInfoCardProps) {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(details.address)}`;

    return (
        <Card className="border-border/60 bg-card/60 shadow-none">
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-3">
                    <div className="flex items-start gap-2 text-muted-foreground">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                        <span className="text-sm leading-6">{details.address}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                        <Ruler className="h-4 w-4 shrink-0" />
                        <span className="text-sm">Gym size {details.areaSize.toLocaleString()} m²</span>
                    </div>
                </div>

                <div className="flex shrink-0 flex-col items-center gap-2 lg:flex-row lg:gap-5">
                    <OfficialGymLink gymName={gymName} />
                    <Button asChild variant="outline" className="w-full sm:min-w-[10rem] sm:w-auto">
                        <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                            Get Directions
                            <ExternalLink className="ml-2 h-4 w-4" />
                        </a>
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
