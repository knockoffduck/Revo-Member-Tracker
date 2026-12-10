import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import {
  fetchGymTrends,
  getGymMeta,
  getGymLiveSnapshot,
  getGymStats,
  resolveGymDate,
  TrendSlot,
} from "@/lib/fetchData";
import { getCurrentUser } from "@/lib/current-user";
import { Gym } from "../gyms/_types";
import DeferredGymChart from "@/app/components/DeferredGymChart";
import GymInfoCard from "@/app/components/GymInfoCard";
import NearbyGymsCard from "@/app/components/NearbyGymsCard";
import GymDaySwitcher from "@/app/components/GymDaySwitcher";
import BestTimeVerdict from "@/app/components/BestTimeVerdict";
import FavoriteButton from "@/app/components/FavoriteButton";
import WeekPlanner, { buildWeekOutlook } from "@/app/components/WeekPlanner";
import { getTrendInsight } from "@/app/components/gym-detail-utils";
import {
  estimatedCapacity,
  findTypicalWindow,
  formatWindowRange,
  getTodayVerdict,
  type BestTimeVerdict as Verdict,
} from "@/app/components/best-time";

// dayjs plugins are global, but extend explicitly here so this module does not
// depend on transitive side-effects from fetchData's import order.
dayjs.extend(utc);
dayjs.extend(timezone);

export default async function GymContent({
  gymName,
  selectedDate,
  stale = false,
}: {
  gymName: string;
  selectedDate?: string;
  /** True when the newest reading is old; stops the copy claiming "live". */
  stale?: boolean;
}) {
  const [gymMeta, user] = await Promise.all([getGymMeta(gymName), getCurrentUser()]);
  const timezone = gymMeta?.timezone || "Australia/Perth";
  const { selectedDay, today } = resolveGymDate(timezone, selectedDate);
  const selectedDateStr = selectedDay.format("YYYY-MM-DD");
  const isToday = selectedDateStr === today;
  const isFuture = selectedDateStr > today;
  const dateMeta = {
    timezone,
    selectedDate: selectedDateStr,
    todayDate: today,
    isToday,
  };

  // One fetch covers the selected weekday's curve and the whole week
  // planner. Future days have no readings, so skip the stats query there.
  const [data, trendsAll, liveSnapshot] = await Promise.all([
    isFuture ? Promise.resolve([] as Gym[]) : getGymStats(gymName, dateMeta.selectedDate, gymMeta ?? undefined),
    gymMeta?.id ? fetchGymTrends(gymMeta.id) : Promise.resolve([]),
    isToday ? getGymLiveSnapshot(gymName, gymMeta ?? undefined) : Promise.resolve(null),
  ]);
  const trendData: TrendSlot[] =
    trendsAll.find((trend) => trend.dayOfWeek === selectedDay.day())?.slots ?? [];

  const currentCount = liveSnapshot?.count ?? null;
  const currentPercentage = liveSnapshot?.percentage ?? null;
  const capacity = estimatedCapacity(gymMeta?.areaSize ?? 0);
  const nowInGymTz = dayjs().tz(timezone);
  const nowSlotTime = `${nowInGymTz.format("HH")}:${String(
    Math.floor(nowInGymTz.minute() / 15) * 15,
  ).padStart(2, "0")}`;

  const trendInsight = getTodayVerdictInsight(isToday, currentCount, trendData, timezone);
  const typicalQuiet = findTypicalWindow(trendData, "quietest");
  const typicalPeak = findTypicalWindow(trendData, "busiest");

  // Past-day facts, only meaningful when the reader has left today.
  const recordedSamples = data.filter((item) => typeof item.count === "number");
  const peakSample = recordedSamples.reduce<Gym | null>(
    (best, item) => (!best || item.count > best.count ? item : best),
    null,
  );
  const dayAverage = recordedSamples.length
    ? Math.round(
        recordedSamples.reduce((total, item) => total + item.count, 0) /
          recordedSamples.length,
      )
    : null;
  const peakTimeLabel = peakSample
    ? dayjs(peakSample.created).tz(timezone).format("h:mm a")
    : null;
  const slotKey = (value: string) => {
    const wall = dayjs(value).tz(timezone);
    const minute = Math.floor(wall.minute() / 15) * 15;
    return `${wall.format("HH")}:${String(minute).padStart(2, "0")}`;
  };
  const coveredSlots = new Set(recordedSamples.map((item) => slotKey(item.created))).size;
  const coveragePercent = Math.round((coveredSlots / 96) * 100);

  const weekdayName = selectedDay.format("dddd");
  let verdict: Verdict;
  if (isToday) {
    verdict = getTodayVerdict({
      slots: trendData,
      nowTime: nowSlotTime,
      livePercentage: currentPercentage,
      liveCount: currentCount,
      estimatedCapacityValue: capacity,
      stale,
      insight: trendInsight,
    });
  } else if (isFuture) {
    verdict = {
      headline: typicalQuiet
        ? `Typical ${weekdayName}: quietest ${formatWindowRange(typicalQuiet)}`
        : `A typical ${weekdayName} (no quiet hour stands out)`,
      detail: typicalPeak
        ? `Usually busiest ${formatWindowRange(typicalPeak)} (about ${typicalPeak.average} members). Actual readings will appear on the day.`
        : "Not enough history yet to pick a quiet hour for this weekday.",
      quietWindow: typicalQuiet,
      peakWindow: typicalPeak,
    };
  } else {
    verdict = {
      headline: peakSample
        ? `Peak ${peakSample.count.toLocaleString("en-AU")} at ${peakTimeLabel}`
        : `No readings recorded for ${selectedDay.format("MMM D")}`,
      detail: [
        dayAverage !== null ? `Average ${dayAverage.toLocaleString("en-AU")} members.` : null,
        recordedSamples.length > 0 && coveragePercent < 90
          ? `${coveragePercent}% of the day was recorded.`
          : null,
      ]
        .filter(Boolean)
        .join(" ") || null,
      quietWindow: typicalQuiet,
      peakWindow: typicalPeak,
    };
  }

  const quietSummaryParts = [
    verdict.quietWindow
      ? `Usually quietest ${formatWindowRange(verdict.quietWindow)} (about ${verdict.quietWindow.average} member${verdict.quietWindow.average === 1 ? "" : "s"}).`
      : null,
    verdict.peakWindow
      ? `Typical peak ${formatWindowRange(verdict.peakWindow)}.`
      : null,
  ].filter(Boolean);

  const localisedData = data.map((item: Gym) => {
    // Convert the database UTC time to the Gym's wall time, then fake UTC
    // so the Chart (which renders in UTC) displays correct wall clock time.
    const gymWallTime = dayjs(item.created).tz(item.timezone);
    const fakeUtcString = gymWallTime.format("YYYY-MM-DDTHH:mm:ss") + "Z";
    return { ...item, created: fakeUtcString };
  });

  const selectedDayLabel = dayjs(`${dateMeta.selectedDate}T00:00:00`).format("MMM D");
  const chartDescription = isToday
    ? "Today's activity vs Average"
    : isFuture
      ? `Typical ${weekdayName} pattern`
      : `Activity for ${selectedDayLabel} vs Average`;

  // Week planner rows: today first, then the next six days.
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
    capacity,
    upcoming,
    selectedDate: dateMeta.selectedDate,
    todayDate: today,
  });

  return (
    <div className="flex flex-col w-full gap-4">
      <BestTimeVerdict
        verdict={verdict}
        percentage={isToday ? currentPercentage : null}
        liveCount={isToday ? currentCount : null}
        stale={stale}
      >
        <FavoriteButton
          gymName={gymName}
          initialFavorites={user?.gymPreferences ?? []}
          isAuthenticated={!!user}
        />
      </BestTimeVerdict>

      <GymDaySwitcher
        gymName={gymName}
        selectedDate={dateMeta.selectedDate}
        todayDate={dateMeta.todayDate}
        timezone={dateMeta.timezone}
      />

      <DeferredGymChart
        data={localisedData}
        trendData={trendData}
        description={chartDescription}
        emptyMessage={
          isFuture
            ? "No typical pattern recorded for this weekday yet."
            : `No member count samples were recorded for ${selectedDayLabel}.`
        }
        currentCount={isToday ? currentCount : peakSample?.count ?? null}
        countLabel={
          isToday ? (stale ? "Latest Count" : "Live Count") : "Peak"
        }
        insight={
          isToday && trendInsight
            ? `${trendInsight.charAt(0).toUpperCase()}${trendInsight.slice(1)} ${stale ? "at the last reading" : "right now"}`
            : null
        }
        live={isToday}
        quietWindow={verdict.quietWindow}
        quietSummary={quietSummaryParts.length > 0 ? quietSummaryParts.join(" ") : null}
      />

      <WeekPlanner gymName={gymName} outlook={weekOutlook} />

      <NearbyGymsCard gymName={gymName} />

      {gymMeta && (
        <GymInfoCard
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

function getTodayVerdictInsight(
  isToday: boolean,
  currentCount: number | null,
  trendData: TrendSlot[],
  timezone: string,
) {
  if (!isToday) return null;
  return getTrendInsight({ currentCount, trendData, gymTimezone: timezone });
}
