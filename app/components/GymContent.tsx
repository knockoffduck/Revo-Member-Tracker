import { buildWeekOutlook } from "./WeekPlanner";
import { estimatedCapacity } from "./best-time";
import type { DataFreshness } from "@/lib/fetchData";
import { packTrends } from "@/lib/compact-trends";
import { Suspense } from "react";
import dayjs from "dayjs";
import { fetchGymTrends, type GymMeta, getGymLiveSnapshot, getChartReadings } from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import GymDayContent from "./GymDayContent";
import GymInfoCard from "./GymInfoCard";
import NearbyGymsCard from "./NearbyGymsCard";
import FavoriteButton from "./FavoriteButton";

export default async function GymContent({
  gymName, today, freshness, gymMeta,
}: {
  gymMeta: GymMeta | null;
  gymName: string;
  today: string;
  freshness: Promise<DataFreshness>;
}) {
  const [todayData, trendsAll, liveSnapshot, { stale }] = await Promise.all([
    getChartReadings(gymName, today, gymMeta),
    gymMeta?.id ? fetchGymTrends(gymMeta.id) : Promise.resolve([]),
    getGymLiveSnapshot(gymName, gymMeta),
    freshness,
  ]);

  const todayDay = dayjs(`${today}T00:00:00`);
  const upcoming = Array.from({ length: 7 }, (_, offset) => {
    const date = todayDay.add(offset, "day");
    return {
      dow: date.day(),
      date: date.format("YYYY-MM-DD"),
      dayLabel: date.format("ddd"),
      dateLabel: date.format("MMM D"),
    };
  });
  const weekOutlook = buildWeekOutlook({
    trends: trendsAll,
    capacity: estimatedCapacity(gymMeta?.areaSize ?? 0),
    upcoming,
    todayDate: today,
  });

  return (
    <div className="flex flex-col w-full gap-4">
      <GymDayContent
        gymName={gymName}
        today={today}
        timezone={gymMeta?.timezone || "Australia/Perth"}
        areaSize={gymMeta?.areaSize ?? 0}
        stale={stale}
        snapshotTime={dayjs().valueOf()}
        todayData={todayData}
        trendsAll={packTrends(trendsAll)}
        weekOutlook={weekOutlook}
        liveSnapshot={liveSnapshot}
      >
        <Suspense fallback={<span className="size-11 shrink-0" />}>
          <GymFavorite gymName={gymName} />
        </Suspense>
      </GymDayContent>
      <Suspense fallback={<p role="status">Loading nearby gyms…</p>}>
        <NearbyGymsCard gymName={gymName} />
      </Suspense>

      {gymMeta && (
        <GymInfoCard
          gymName={gymName}
          details={{
            address: gymMeta.address,
            postcode: gymMeta.postcode,
            state: gymMeta.state,
            areaSize: gymMeta.areaSize,
            timezone: gymMeta.timezone,
          }}
        />
      )}
    </div>
  );
}

async function GymFavorite({ gymName }: {
  gymName: string;
}) {
  const current = await getCurrentUser();
  return <FavoriteButton gymName={gymName} initialFavorites={current?.gymPreferences ?? []} isAuthenticated={!!current} />;
}
