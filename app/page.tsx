import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDataFreshness, getGyms } from "@/lib/fetchData";
import { getCrowdLevelMeta } from "./components/CrowdLevelBadge";
import StaleDataBanner, { formatFreshnessAge } from "./components/StaleDataBanner";
import RefreshButton from "./components/RefreshButton";
import type { Gym } from "./gyms/_types";

// The hero is only as useful as the numbers in it, so it is rendered per request.
export const dynamic = "force-dynamic";

export default async function LandingPage() {
  let quietest: Gym[] = [];
  let totalGyms = 0;

  try {
    const response = await getGyms(undefined, { key: "percentage", direction: "asc" }, true);
    totalGyms = response.data.length;
    // Quietest first: the hero answers the main question, not its inverse.
    // Gyms with no reading are excluded rather than shown as quiet 0%.
    quietest = response.data
      .filter((gym) => gym.percentage != null)
      .sort((a, b) => (a.percentage ?? 0) - (b.percentage ?? 0))
      .slice(0, 3);
  } catch (error) {
    console.error("[home] could not load live counts:", error);
  }

  const freshness = await getDataFreshness();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-8">
      <StaleDataBanner freshness={freshness} className="pt-6" />
      <div className="grid items-center gap-8 py-9 sm:py-14 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <section className="min-w-0">
          <h1 className="max-w-lg text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            How busy is your gym?
          </h1>
          <p className="mt-4 max-w-md text-pretty leading-relaxed text-muted-foreground">
            Check member counts across Revo Fitness locations before you train.
          </p>

          <form action="/gyms" className="mt-6 flex w-full max-w-lg items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                name="query"
                placeholder="Search a suburb"
                aria-label="Search gyms"
                className="h-12 w-full rounded-lg border border-muted-foreground bg-background pl-10 pr-2 text-base outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring"
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="h-12 rounded-lg bg-[hsl(var(--revo))] px-5 text-[hsl(var(--on-revo))] hover:bg-[hsl(var(--revo))]/90"
            >
              Search
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 text-sm">
            <Link
              href="/gyms"
              className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline"
            >
              Browse all {totalGyms > 0 ? totalGyms : ""} gyms
            </Link>
            <Link
              href="https://revofitness.com.au"
              target="_blank"
              rel="noreferrer"
              className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Revo Fitness website
            </Link>
          </div>
        </section>

        <section className="dark occupancy-board min-w-0 rounded-2xl border border-border bg-card px-4 text-foreground sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-x-3 py-4">
            <h2 className="text-lg font-semibold">
              {freshness.stale ? "Quietest at last update" : "Quietest right now"}
            </h2>
            <RefreshButton className="h-11" />
          </div>
          {freshness.stale && (
            <p className="pb-4 text-sm text-muted-foreground">{formatFreshnessAge(freshness.ageMinutes)}</p>
          )}
          {quietest.length > 0 ? (
            <ul className="divide-y divide-border border-y border-border">
              {quietest.map((gym) => {
                const percentage = Math.round(gym.percentage ?? 0);
                const crowd = getCrowdLevelMeta(gym.percentage ?? percentage);
                return (
                  <li key={gym.id}>
                    <Link
                      href={`/gyms/${gym.gymName}`}
                      className="group flex items-center gap-3 py-4 hover:bg-muted/50 sm:gap-5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold">{gym.gymName}</p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                          <span>{gym.state}</span>
                          <span>
                            {gym.count} member{gym.count === 1 ? "" : "s"}
                          </span>
                        </p>
                      </div>
                      <div className="w-20 shrink-0 sm:w-32">
                        <div className="flex items-center justify-end gap-3">
                          <span className={`hidden text-sm sm:block ${crowd.textClasses}`}>
                            {crowd.label}
                          </span>
                          <span className="text-xl font-semibold tabular-nums">{percentage}%</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                          <div
                            className={`h-full ${crowd.barClasses}`}
                            style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
                          />
                        </div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p role="status" className="border-y border-border py-8 text-muted-foreground">
              No crowd readings available. Try refreshing in a few minutes.
            </p>
          )}
          <Link
            href="/gyms"
            className="flex min-h-14 items-center text-sm font-medium underline-offset-4 hover:underline"
          >
            See all gyms
          </Link>
        </section>
      </div>

      <section className="border-t border-border py-10 sm:py-14">
        <div className="grid gap-7 sm:grid-cols-3 sm:gap-12">
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-foreground">Peak times</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Each gym page charts today against its own weekly average, so quiet hours are easy to spot.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-foreground">Favourites</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Save the gyms you actually use. They stay on this device, or sync if you sign in.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-foreground">Squat racks</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Rack counts and members per rack, so leg day doesn&apos;t start with a queue.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
