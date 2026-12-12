"use client";

import OfficialGymLink from "./OfficialGymLink";
import { useEffect, useState } from "react";
import { Heart, Clock, Maximize2, Dumbbell } from "lucide-react";
import Link from "next/link";
import { getCrowdLevelMeta } from "@/app/components/CrowdLevelBadge";
import { estimatedCapacity } from "@/app/components/best-time";

type Gym = {
  id: string;
  created: string;
  count: number;
  ratio: number;
  gymName: string;
  percentage: number | null;
  gymId: string;
  areaSize: number;
  state: string;
  squatRacks: number;
  postcode: number;
  address: string;
};

interface LocationCardProps {
  gym: Gym;
  className?: string;
  isFavorite?: boolean;
  onToggleFavorite?: (gymName: string) => void;
  /** True when the newest reading is old: stop saying "now". */
  stale?: boolean;
}

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

const parseUtcDateString = (dateString: string): Date => {
  const normalizedDateString = dateString.includes("T") ? dateString : dateString.replace(" ", "T");
  const utcDateString = /[zZ]|[+-]\d{2}:\d{2}$/.test(normalizedDateString)
    ? normalizedDateString
    : `${normalizedDateString}Z`;

  return new Date(utcDateString);
};

/** "3 min ago" reads better than a bare clock time that could be any day. */
function relativeTime(from: Date, now: number) {
  const seconds = Math.max(0, Math.round((now - from.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const LocationCard: React.FC<LocationCardProps> = ({
  gym,
  className,
  isFavorite = false,
  onToggleFavorite,
  stale = false,
}) => {
  const { gymName: name, count, areaSize: size, created, percentage, squatRacks } = gym;

  const parsedCreated = parseUtcDateString(created);
  const [now, setNow] = useState(() => Date.now());

  // Keeps "Updated 2 min ago" honest without re-fetching anything.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const absoluteUpdated = Number.isNaN(parsedCreated.getTime()) ? "" : timeFormatter.format(parsedCreated);
  const relativeUpdated = Number.isNaN(parsedCreated.getTime()) ? "" : relativeTime(parsedCreated, now);

  // One crowd vocabulary for the whole app (see CrowdLevelBadge). A null
  // percentage is unknown, never rendered as a quiet 0%.
  const crowd = percentage != null ? getCrowdLevelMeta(percentage) : null;
  const roundedPercentage = percentage != null ? Math.round(percentage) : null;

  const estimatedCap = estimatedCapacity(size);
  const squatRank = squatRacks > 0 ? Math.max(1, Math.round((count / squatRacks) * 10) / 10) : 0;

  return (
    <div className={`relative min-w-0 w-full group ${className || ""}`}>
      <div className="flex h-full flex-col bg-card border border-border rounded-xl transition-colors hover:border-muted-foreground/40">
        <Link
          href={`/gyms/${name}`}
          aria-label={`${name}${crowd ? `, ${crowd.label.toLowerCase()}, ${roundedPercentage}% full` : ", no recent reading"}`}
          className="flex flex-1 flex-col rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {/* --- HEADER --- */}
          <div className="p-5 pb-4 pr-14 flex justify-between items-start gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-xl font-semibold tracking-tight">{name}</h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                <span>
                  {gym.state} {gym.postcode || ""}
                </span>
                <span className="inline-flex items-center gap-1" title="Gym floor size">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {size}m²
                </span>
              </p>
            </div>
          </div>

          {/* --- MAIN STAT: % full is the comparable number, so it leads --- */}
          <div className="px-5 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-4xl font-semibold tracking-tight tabular-nums">
                {roundedPercentage != null ? `${roundedPercentage}%` : "—"}
              </span>
              <span
                className={`rounded-md px-2 py-1 text-sm font-medium ${crowd?.colorClasses ?? "bg-muted text-muted-foreground"}`}
              >
                {crowd?.label ?? "No recent reading"}
              </span>
            </div>

            <div
              className="relative mt-3 w-full h-2 bg-secondary rounded-full overflow-hidden"
              role="progressbar"
              aria-label={`${name} occupancy`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                roundedPercentage == null ? undefined : Math.min(100, Math.max(0, roundedPercentage))
              }
              aria-valuetext={roundedPercentage != null ? `${roundedPercentage}% full` : "unknown"}
            >
              <div
                className={`h-full ${crowd ? crowd.barClasses : "bg-muted-foreground/30"} bg-gradient-to-r from-transparent to-foreground/10`}
                style={{ width: `${Math.min(100, Math.max(0, percentage ?? 0))}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm tabular-nums">
              <span>
                {count.toLocaleString("en-AU")} member{count === 1 ? "" : "s"}{" "}
                {stale ? "at last update" : "now"}
              </span>
              <span className="text-muted-foreground" title="Capacity estimated from gym floor size">
                {estimatedCap > 0 ? `Est. capacity ${estimatedCap}` : "Capacity unavailable"}
              </span>
            </div>
          </div>

          {/* --- SQUAT RACKS: neutral words, colour carries no second scale --- */}
          {squatRacks > 0 && (
            <div className="mx-5 flex flex-wrap items-center justify-between gap-2 border-t border-border py-3">
              <div className="flex shrink-0 items-center gap-2">
                <Dumbbell className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                <span className="whitespace-nowrap text-sm text-card-foreground">
                  {squatRacks} rack{squatRacks === 1 ? "" : "s"}
                </span>
              </div>
              <span className="whitespace-nowrap text-sm text-muted-foreground">
                {count === 0 ? "0" : `~${Math.max(1, Math.round(squatRank))}`} per rack
              </span>
            </div>
          )}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-b-xl border-t border-border bg-muted/50 px-5 text-xs text-muted-foreground">
          <OfficialGymLink gymName={name} />
          <div
            className="flex items-center gap-1.5"
            title={absoluteUpdated ? `Updated at ${absoluteUpdated}` : undefined}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{relativeUpdated ? `Updated ${relativeUpdated}` : "Update time unknown"}</span>
          </div>
        </div>
      </div>

      {/* Favourite sits outside the stretched link: no nested interactives. */}
      <button
        onClick={() => onToggleFavorite?.(name)}
        aria-label={isFavorite ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
        aria-pressed={isFavorite}
        className={`absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isFavorite ? "text-red-500 hover:bg-red-500/10" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
      >
        <Heart className={`w-5 h-5 ${isFavorite ? "fill-current" : ""}`} aria-hidden="true" />
      </button>
    </div>
  );
};
