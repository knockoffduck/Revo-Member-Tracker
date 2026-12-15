import { Suspense } from "react";
import dayjs from "dayjs";
import { fetchGymTrends, type GymMeta, getGymLiveSnapshot, getChartReadings } from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import GymDayContent from "./GymDayContent";
import GymInfoCard from "./GymInfoCard";
import NearbyGymsCard from "./NearbyGymsCard";
import FavoriteButton from "./FavoriteButton";

export default async function GymContent({
  gymName, today, stale, gymMeta,
}: {
  gymMeta: GymMeta | null;
  gymName: string;
  today: string;
  stale: boolean;
}) {
  const [todayData, trendsAll, liveSnapshot] = await Promise.all([
    getChartReadings(gymName, today, gymMeta),
    gymMeta?.id ? fetchGymTrends(gymMeta.id) : Promise.resolve([]),
    getGymLiveSnapshot(gymName, gymMeta),
  ]);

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
        trendsAll={trendsAll}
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
