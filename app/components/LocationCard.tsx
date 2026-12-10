"use client";

import { useEffect, useState } from "react";
import { Heart, Clock, MapPin, ArrowUpRight, Dumbbell } from 'lucide-react';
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
  const normalizedDateString = dateString.includes("T")
    ? dateString
    : dateString.replace(" ", "T");
  const utcDateString =
    /[zZ]|[+-]\d{2}:\d{2}$/.test(normalizedDateString)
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

export const LocationCard: React.FC<LocationCardProps> = ({ gym, className, isFavorite = false, onToggleFavorite, stale = false }) => {

  const {
    gymName: name,
    count,
    areaSize: size,
    created,
    percentage,
    squatRacks
  } = gym;

  const parsedCreated = parseUtcDateString(created);
  const [now, setNow] = useState(() => Date.now());

  // Keeps "Updated 2 min ago" honest without re-fetching anything.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const absoluteUpdated = Number.isNaN(parsedCreated.getTime())
    ? ""
    : timeFormatter.format(parsedCreated);
  const relativeUpdated = Number.isNaN(parsedCreated.getTime())
    ? ""
    : relativeTime(parsedCreated, now);

  // One crowd vocabulary for the whole app (see CrowdLevelBadge). A null
  // percentage is unknown, never rendered as a quiet 0%.
  const crowd = percentage != null ? getCrowdLevelMeta(percentage) : null;
  const roundedPercentage = percentage != null ? Math.round(percentage) : null;

  const estimatedCap = estimatedCapacity(size);
  const squatRank = squatRacks > 0 ? Math.max(1, Math.round((count / squatRacks) * 10) / 10) : 0;

  return (
    <div className={`relative w-full max-w-sm group ${className || ''}`}>
      <div className="w-full bg-card border border-border rounded-xl overflow-hidden transition-colors hover:border-muted-foreground/40">
        <Link
          href={`/gyms/${name}`}
          aria-label={`${name}${crowd ? `, ${crowd.label.toLowerCase()}, ${roundedPercentage}% full` : ", no recent reading"}`}
          className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
        {/* --- HEADER --- */}
        <div className="p-5 pb-2 pr-14 flex justify-between items-start gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-card-foreground flex items-center gap-2">
              <span className="truncate">{name}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity" aria-hidden="true" />
            </h2>
            <div className="flex items-center gap-1.5 mt-1">
              {crowd ? (
                <>
                  <span className={`h-2 w-2 rounded-full ${crowd.barClasses}`} aria-hidden="true" />
                  <span className={`text-sm font-medium ${crowd.textClasses}`}>{crowd.label}</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-muted-foreground/40" aria-hidden="true" />
                  <span className="text-sm font-medium text-muted-foreground">No recent reading</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* --- MAIN STAT: % full is the comparable number, so it leads --- */}
        <div className="px-5 pb-4">
          <div className="flex items-baseline justify-between gap-3">
            {roundedPercentage != null ? (
              <div className="flex items-baseline gap-2">
                <span className={`text-5xl font-bold tracking-tight tabular-nums ${crowd!.textClasses}`}>
                  {roundedPercentage}%
                </span>
                <span className="text-sm text-muted-foreground">full</span>
              </div>
            ) : (
              <span className="text-lg font-medium text-muted-foreground">Unknown right now</span>
            )}
            <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
              {count.toLocaleString("en-AU")} member{count === 1 ? "" : "s"} {stale ? "at last update" : "now"}
            </span>
          </div>

          <div
            className="relative mt-3 w-full h-2.5 bg-secondary rounded-full overflow-hidden"
            role="progressbar"
            aria-label={`${name} occupancy`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={roundedPercentage ?? undefined}
            aria-valuetext={roundedPercentage != null ? `${roundedPercentage}% full` : "unknown"}
          >
            <div
              className={`h-full ${crowd ? crowd.barClasses : "bg-muted-foreground/30"} transition-all duration-700 ease-out motion-reduce:transition-none`}
              style={{ width: `${Math.min(100, Math.max(0, percentage ?? 0))}%` }}
            />
          </div>

          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            {roundedPercentage != null && estimatedCap > 0 ? (
              <span>{roundedPercentage}% of ~{estimatedCap} capacity (estimated from gym size)</span>
            ) : (
              <span>Capacity estimate unavailable</span>
            )}
          </div>
        </div>

        {/* --- SQUAT RACKS: neutral words, colour carries no second scale --- */}
        {squatRacks > 0 && (
          <div className="bg-muted/30 border-t border-border px-5 py-3 flex items-center justify-between gap-3">
            <div className="flex shrink-0 items-center gap-2">
              <Dumbbell className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <span className="whitespace-nowrap text-sm text-card-foreground">
                {squatRacks} rack{squatRacks === 1 ? "" : "s"}
              </span>
            </div>
            <span className="whitespace-nowrap text-sm text-muted-foreground">
              ~{Math.max(1, Math.round(squatRank))} per rack
            </span>
          </div>
        )}

        {/* --- FOOTER --- */}
        <div className="bg-muted/50 border-t border-border px-5 py-2.5 flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5" title="Gym floor size">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{size}m²</span>
          </div>

          <div className="flex items-center gap-1.5" title={absoluteUpdated ? `Updated at ${absoluteUpdated}` : undefined}>
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Updated {relativeUpdated}</span>
          </div>
        </div>
        </Link>
      </div>

      {/* Favourite sits outside the stretched link: no nested interactives. */}
      <button
        onClick={() => onToggleFavorite?.(name)}
        aria-label={isFavorite ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
        aria-pressed={isFavorite}
        className={`absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isFavorite ? 'text-red-500 hover:bg-red-500/10' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
      >
        <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
      </button>
    </div>
  );
};
