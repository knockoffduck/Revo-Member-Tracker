import Link from "next/link";
import dayjs from "dayjs";
import { getDataFreshness, getGyms, replayHistory } from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import { gymAccess } from "@/lib/gym-hours";
import { location } from "@/lib/replay-map";
import Replay from "./Replay";
import RefreshButton from "./components/RefreshButton";
import StaleDataBanner from "./components/StaleDataBanner";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [snapshot, user, freshness] = await Promise.all([
    getGyms(undefined, { key: "gymName", direction: "asc" }, true).catch(
      () => null,
    ),
    getCurrentUser(),
    getDataFreshness(),
  ]);
  const groups = new Map<string, NonNullable<typeof snapshot>["data"]>();
  for (const gym of snapshot?.data ?? []) {
    const group = groups.get(gym.timezone) ?? [];
    group.push(gym);
    groups.set(gym.timezone, group);
  }
  const latest = dayjs.utc(snapshot?.timestamp);
  const regions = await Promise.all(
    [...groups].map(async ([zone, group]) => {
      const local = latest.tz(zone);
      const end = latest
        .subtract(local.minute(), "minute")
        .startOf("minute")
        .format("YYYY-MM-DD HH:mm:ss[Z]");
      const history = await replayHistory(
        group.map((g) => g.gymId),
        end,
        zone,
      ).catch((error) => {
        console.error("Replay history unavailable", zone, error);
        return null;
      });
      const zoneLabel =
        new Intl.DateTimeFormat("en-AU", {
          timeZone: zone,
          timeZoneName: "short",
        })
          .formatToParts(latest.toDate())
          .find((p) => p.type === "timeZoneName")?.value ?? zone;
      return {
        history,
        pins: group.flatMap((g, i) => {
          const position = location(g);
          if (!position) return [];
          return [
            {
              ...position,
              name: g.gymName,
              closed: gymAccess(g, snapshot!.fetchedAt)?.closed ?? false,
              id: g.gymId,
              state: g.state,
              series: [
                ...(history?.[i] ?? []),
                { count: g.count, percentage: g.percentage },
              ],
              time: local.format("h:mm a"),
              zone: zoneLabel,
              date: local.isSame(dayjs().tz(zone), "day")
                ? "today"
                : local.format("D MMM"),
            },
          ];
        }),
      };
    }),
  );
  const pins = regions
    .flatMap((r) => r.pins)
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="mx-auto max-w-[1440px] [container-type:inline-size]">
      <StaleDataBanner freshness={freshness} />
      {pins.length ? (
        <Replay
          gyms={pins}
          initialFavorites={user?.gymPreferences ?? []}
          isAuthenticated={!!user}
        />
      ) : (
        <h1 className="p-10 text-2xl">Gym readings are unavailable</h1>
      )}
      <div className="flex flex-wrap items-center gap-4 border-t px-6 py-4 text-sm text-muted-foreground">
        <span>Australia · Approximate gym locations</span>
        {regions.some((r) => !r.history) && (
          <span>Some hourly history is unavailable</span>
        )}
        <Link
          className="ml-auto text-foreground underline"
          href="/gyms?view=all"
        >
          Browse all gyms
        </Link>
        <RefreshButton />
      </div>
    </div>
  );
}
