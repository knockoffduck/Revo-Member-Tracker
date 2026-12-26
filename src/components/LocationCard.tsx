import OfficialGymLink from "./OfficialGymLink";
import type { Gym } from "../app/gyms/_types";
import { Heart, Clock, Maximize2, Dumbbell } from "lucide-solid";

import { getCrowdLevelMeta } from "./CrowdLevelBadge";
import { estimatedCapacity } from "./best-time";

interface LocationCardProps {
  gym: Gym;
  access?: { closed: boolean; label: string } | null;
  now: number;
  className?: string;
  isFavorite?: boolean;
  onToggleFavorite?: (gymName: string) => void;
  /** True when the newest reading is old: stop saying "now". */
  stale?: boolean;
  hidden?: boolean;
}

const parseUtcDateString = (dateString: string): Date => {
  const normalizedDateString = dateString.includes("T")
    ? dateString
    : dateString.replace(" ", "T");
  const utcDateString = /[zZ]|[+-]\d{2}:\d{2}$/.test(normalizedDateString)
    ? normalizedDateString
    : `${normalizedDateString}Z`;

  return new Date(utcDateString);
};

/** "3 min ago" reads better than a bare clock time that could be any day. */
function relativeTime(from: Date, now: number) {
  const seconds = Math.max(0, Math.floor((now - from.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const LocationCard = (props: LocationCardProps) => {
  const gym = () => props.gym;
  const parsedCreated = () => parseUtcDateString(gym().created);
  const absoluteUpdated = () =>
    Number.isNaN(parsedCreated().getTime())
      ? ""
      : parsedCreated().toUTCString();
  const relativeUpdated = () =>
    Number.isNaN(parsedCreated().getTime())
      ? ""
      : relativeTime(parsedCreated(), props.now);

  // One crowd vocabulary for the whole app (see CrowdLevelBadge). A null
  // percentage is unknown, never rendered as a quiet 0%.
  const crowd = () =>
    gym().percentage != null ? getCrowdLevelMeta(gym().percentage!) : null;
  const roundedPercentage = () =>
    gym().percentage != null ? Math.round(gym().percentage!) : null;
  const squatRank = () =>
    gym().squatRacks > 0
      ? Math.max(1, Math.round(gym().count / gym().squatRacks))
      : 0;

  return (
    <div class={`location-card relative min-w-0 w-full group ${props.hidden ? "hidden" : ""} ${props.className || ""}`}>
      <div class="flex h-full flex-col bg-card border border-border rounded-xl transition-colors hover:border-muted-foreground/40">
        <a
          href={`/gyms/${encodeURIComponent(gym().gymName)}`}
          aria-label={`${gym().gymName}${props.access ? ", " + props.access.label : ""}${props.access?.closed ? "" : crowd() ? `, ${crowd()!.label.toLowerCase()}, ${roundedPercentage()}% full` : ", no recent reading"}`}
          class="flex flex-1 flex-col rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <div class="p-5 pb-4 pr-14 flex justify-between items-start gap-3">
            <div class="min-w-0">
              <h2 class="break-words text-xl font-semibold tracking-tight">
                {gym().gymName}
              </h2>
              {props.access && (
                <p class="text-sm font-medium text-muted-foreground">
                  {props.access.label}
                </p>
              )}
              <p class="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                <span>
                  {gym().state} {gym().postcode || ""}
                </span>
                <span
                  class="inline-flex items-center gap-1"
                  title="Gym floor size"
                >
                  <Maximize2 class="h-3.5 w-3.5" aria-hidden="true" />
                  {gym().areaSize}m²
                </span>
              </p>
            </div>
          </div>

          <div class="px-5 pb-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-4xl font-semibold tracking-tight tabular-nums">
                {roundedPercentage() != null ? `${roundedPercentage()}%` : "—"}
              </span>
              <span
                class={`rounded-md px-2 py-1 text-sm font-medium ${props.access?.closed ? "bg-muted text-muted-foreground" : (crowd()?.colorClasses ?? "bg-muted text-muted-foreground")}`}
              >
                {props.access?.closed
                  ? "Closed"
                  : (crowd()?.label ?? "No recent reading")}
              </span>
            </div>

            <div
              class="relative mt-3 w-full h-2 bg-secondary rounded-full overflow-hidden"
              role="progressbar"
              aria-label={`${gym().gymName} occupancy`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                roundedPercentage() == null
                  ? undefined
                  : Math.min(100, Math.max(0, roundedPercentage()!))
              }
              aria-valuetext={
                roundedPercentage() != null
                  ? `${roundedPercentage()}% full`
                  : "unknown"
              }
            >
              <div
                class={`h-full ${crowd() ? crowd()!.barClasses : "bg-muted-foreground/30"} bg-gradient-to-r from-transparent to-foreground/10`}
                style={{
                  width: `${Math.min(100, Math.max(0, gym().percentage ?? 0))}%`,
                }}
              />
            </div>

            <div class="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm tabular-nums">
              <span>
                {gym().count.toLocaleString("en-AU")} member
                {gym().count === 1 ? "" : "s"}{" "}
                {props.stale ? "at last update" : "now"}
              </span>
              <span
                class="text-muted-foreground"
                title="Capacity estimated from gym floor size"
              >
                {estimatedCapacity(gym().areaSize) > 0
                  ? `Est. capacity ${estimatedCapacity(gym().areaSize)}`
                  : "Capacity unavailable"}
              </span>
            </div>
          </div>

          {gym().squatRacks > 0 && (
            <div class="mx-5 flex flex-wrap items-center justify-between gap-2 border-t border-border py-3">
              <div class="flex shrink-0 items-center gap-2">
                <Dumbbell
                  class="w-4 h-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <span class="whitespace-nowrap text-sm text-card-foreground">
                  {gym().squatRacks} rack{gym().squatRacks === 1 ? "" : "s"}
                </span>
              </div>
              <span class="whitespace-nowrap text-sm text-muted-foreground">
                {gym().count === 0 ? "0" : `~${squatRank()}`} per rack
              </span>
            </div>
          )}
        </a>
        <div class="flex flex-wrap items-center justify-between gap-x-2 rounded-b-xl border-t border-border bg-muted/50 px-5 text-xs text-muted-foreground">
          <OfficialGymLink gymName={gym().gymName} />
          <div
            class="flex items-center gap-1.5"
            title={
              absoluteUpdated() ? `Updated at ${absoluteUpdated()}` : undefined
            }
          >
            <Clock class="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {relativeUpdated()
                ? `Updated ${relativeUpdated()}`
                : "Update time unknown"}
            </span>
          </div>
        </div>
      </div>

      <button
        onClick={() => props.onToggleFavorite?.(gym().gymName)}
        aria-label={
          props.isFavorite
            ? `Remove ${gym().gymName} from favourites`
            : `Add ${gym().gymName} to favourites`
        }
        aria-pressed={props.isFavorite}
        class={`absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${props.isFavorite ? "text-red-500 hover:bg-red-500/10" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
      >
        <Heart
          class={`w-5 h-5 ${props.isFavorite ? "fill-current" : ""}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
};
