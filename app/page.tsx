import Link from "next/link";
import dayjs from "dayjs";
import { getDataFreshness, getGyms, replayHistory } from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import suburbs from "@/lib/perth-suburbs.json";
import Replay from "./Replay";
import RefreshButton from "./components/RefreshButton";
import StaleDataBanner from "./components/StaleDataBanner";

export const dynamic = "force-dynamic";
const mercator = (lat: number) => Math.asinh(Math.tan((lat * Math.PI) / 180));

export default async function Home() {
  const [snapshot, user, freshness] = await Promise.all([
    getGyms(undefined, { key: "gymName", direction: "asc" }, true).catch(
      () => null,
    ),
    getCurrentUser(),
    getDataFreshness(),
  ]);
  const local = (snapshot?.data ?? []).flatMap((g) => {
    const fallback = suburbs[g.gymName as keyof typeof suburbs];
    const lat = g.latitude || fallback?.[0],
      lng = g.longitude || fallback?.[1];
    if (!lat || !lng) return [];
    const x = (lng - 115.675) / 0.33,
      y =
        (mercator(lat) - mercator(-31.765)) /
        (mercator(-31.99) - mercator(-31.765));
    if (x < 0 || x > 1 || y < 0 || y > 1) return [];
    return [
      {
        x,
        y,
        name: g.gymName,
        id: g.gymId,
        count: g.count,
        percentage: g.percentage,
      },
    ];
  });
  const latest = dayjs.utc(snapshot?.timestamp).tz("Australia/Perth");
  const history = local.length
    ? await replayHistory(
        local.map((g) => g.id),
        latest.startOf("hour").utc().format("YYYY-MM-DD HH:mm:ss[Z]"),
      ).catch((error) => {
        console.error("Replay history unavailable", error);
        return null;
      })
    : null;
  return (
    <div className="mx-auto max-w-[1440px] [container-type:inline-size]">
      <StaleDataBanner freshness={freshness} />
      {local.length ? (
        <Replay
          gyms={local.map((g, i) => ({
            ...g,
            series: [
              ...(history?.[i] ?? []),
              { count: g.count, percentage: g.percentage },
            ],
          }))}
          time={latest.format("h:mm a")}
          date={
            latest.isSame(dayjs().tz("Australia/Perth"), "day")
              ? "today"
              : latest.format("D MMM")
          }
          initialFavorites={user?.gymPreferences ?? []}
          isAuthenticated={!!user}
        />
      ) : (
        <h1 className="p-10 text-2xl">Perth readings are unavailable</h1>
      )}
      <div className="flex flex-wrap items-center gap-4 border-t px-6 py-4 text-sm text-muted-foreground">
        <span>Perth · AWST · Approximate locations</span>
        {local.length > 0 && !history && (
          <span>Hourly history unavailable</span>
        )}
        <Link className="ml-auto text-foreground underline" href="/gyms">
          Browse all gyms
        </Link>
        <RefreshButton />
      </div>
    </div>
  );
}
