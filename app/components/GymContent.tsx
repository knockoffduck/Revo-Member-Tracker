import { Suspense } from "react";
import dayjs from "dayjs";
import { fetchGymTrends, getGymMeta, getGymLiveSnapshot, getGymStats } from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import GymDayContent from "./GymDayContent";
import GymInfoCard from "./GymInfoCard";
import NearbyGymsCard from "./NearbyGymsCard";
import FavoriteButton from "./FavoriteButton";

export default async function GymContent({
  gymName, today, stale,
}: {
  gymName: string;
  today: string;
  stale: boolean;
}) {
  const [gymMeta, user] = await Promise.all([getGymMeta(gymName), getCurrentUser()]);
  const [todayData, trendsAll, liveSnapshot] = await Promise.all([
    getGymStats(gymName, today, gymMeta),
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
        <FavoriteButton
          gymName={gymName}
          initialFavorites={user?.gymPreferences ?? []}
          isAuthenticated={!!user}
        />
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
