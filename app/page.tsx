import Link from "next/link";
import dayjs from "dayjs";
import { getDataFreshness, getGyms, replayHistory, replayRollup } from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import { gymAccess } from "@/lib/gym-hours";
import { location } from "@/lib/replay-map";
import Replay from "./Replay";
import RefreshButton from "./components/RefreshButton";
import StaleDataBanner from "./components/StaleDataBanner";

export const dynamic = "force-dynamic";

export default async function Home() {
  const rollup = replayRollup();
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
  const regions = [...groups].map(([zone, group]) => {
    const local = latest.tz(zone);
    const end = latest
      .subtract(local.minute(), "minute")
      .startOf("minute")
      .format("YYYY-MM-DD HH:mm:ss[Z]");
    const date = local.format("YYYY-MM-DD") === dayjs().tz(zone).format("YYYY-MM-DD") ? "today" : local.format("D MMM");
    const time = local.format("h:mm a");
    const ids = group.map(g => g.gymId);
    const history = rollup.then(data => replayHistory(ids, end, zone, data))
      .then(rows => ids.map((id, i) => [id, rows[i]] as const))
      .catch(error => {
        console.error("Replay history unavailable", zone, error);
        return [];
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
      pins: group.flatMap((g) => {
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
              ...Array<null>(local.hour()).fill(null),
              { count: g.count, percentage: g.percentage },
            ],
            time,
            zone: zoneLabel,
            date,
          },
        ];
      }),
    };
  });
  const history = Promise.all(regions.map(r => r.history)).then(rows => Object.fromEntries(rows.flat()));
  const pins = regions
    .flatMap((r) => r.pins)
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="mx-auto max-w-[1440px] [container-type:inline-size]">
      <StaleDataBanner freshness={freshness} />
      {pins.length ? (
        <Replay
          gyms={pins}
          history={history}
          initialFavorites={user?.gymPreferences ?? []}
          isAuthenticated={!!user}
        />
      ) : (
        <h1 className="p-10 text-2xl">Gym readings are unavailable</h1>
      )}
      <div className="flex flex-wrap items-center gap-4 border-t px-6 py-4 text-sm text-muted-foreground">
        <span>Australia · Approximate gym locations</span>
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
