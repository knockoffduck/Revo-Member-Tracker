import { revoSlug } from "@/lib/revo-location";
import { ExternalLink } from "lucide-react";

export default function OfficialGymLink({ gymName }: { gymName: string }) {
  // Revo lists only the current Cockburn site, at a different address.
  const original = gymName === "Cockburn (Original)";
  const location = original ? "Cockburn" : gymName;
  const slug = revoSlug(location);

  return (
    <a
      href={`https://revofitness.com.au/gyms/${encodeURIComponent(slug)}/`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Official Revo Fitness page for ${original ? "current Cockburn gym" : location} (opens in a new tab)`}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {original ? "Current Cockburn gym" : "View on Revo"}
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}
