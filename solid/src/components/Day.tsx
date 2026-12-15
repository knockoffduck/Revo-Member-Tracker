import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezonePlugin from "dayjs/plugin/timezone";
import { Heart } from "lucide-solid";
import type { Gym } from "../app/gyms/_types";
import type { ChartReading, GymTrend, TrendSlot } from "../lib/fetchData";
import {
  estimatedCapacity,
  findTypicalWindow,
  getTodayVerdict,
  type BestTimeVerdict as Verdict,
} from "./best-time";
import { getTrendInsight } from "./gym-detail-utils";
import WeekPlanner, { type WeekDayOutlook } from "./WeekPlanner";
import BestTimeVerdict from "./BestTimeVerdict";
import Chart from "./Chart";
import RefreshButton from "./RefreshButton";
import {
  Card,
  CardContent,
  CardTitle,
  CardDescription,
  CardHeader,
} from "./Card";
dayjs.extend(utc);
dayjs.extend(timezonePlugin);
function Activity(
  props: Parameters<typeof Chart>[0] & { insight?: string | null },
) {
  return (
    <Card class="w-full overflow-hidden">
      <CardHeader class="gap-4 border-b px-4 py-4 sm:px-6 sm:py-5">
        <div class="flex items-start justify-between gap-2">
          <div class="grid min-w-0 flex-1 grid-cols-1 gap-1 text-left">
            <CardTitle class="text-xl">Member activity</CardTitle>
            <CardDescription class="max-w-[28rem] text-sm leading-relaxed">
              {props.description}
            </CardDescription>
            {props.insight && (
              <p class="pt-1 text-sm font-medium text-foreground/90">
                {props.insight}
              </p>
            )}
          </div>
          <RefreshButton class="h-11" />
        </div>
      </CardHeader>
      <CardContent class="px-3 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
        <Chart {...props} />
      </CardContent>
    </Card>
  );
}
export default function Day({
  today,
  selectedDateStr,
  liveSnapshot,
  trendsAll,
  data,
  weekOutlook,
  snapshotTime,
  stale,
  selectDate,
  has,
  toggle,
}: {
  today: string;
  selectedDateStr: string;
  liveSnapshot: Gym;
  trendsAll: GymTrend[];
  data: ChartReading[];
  weekOutlook: WeekDayOutlook[];
  snapshotTime: number;
  stale: boolean;
  selectDate: (d: string) => void;
  has: (n: string) => boolean;
  toggle: (n: string) => void;
}) {
  const { areaSize, timezone } = liveSnapshot;
  const selectedDay = dayjs(selectedDateStr);
  const isToday = selectedDateStr === today;
  const isFuture = selectedDateStr > today;
  const trendData: TrendSlot[] =
    trendsAll.find((trend) => trend.dayOfWeek === selectedDay.day())?.slots ??
    [];

  const currentCount = liveSnapshot?.count ?? null;
  const currentPercentage = liveSnapshot?.percentage ?? null;
  const capacity = estimatedCapacity(areaSize);
  const nowInGymTz = dayjs(snapshotTime).tz(timezone);
  const nowSlotTime = `${nowInGymTz.format("HH")}:${String(
    Math.floor(nowInGymTz.minute() / 15) * 15,
  ).padStart(2, "0")}`;

  const trendInsight = isToday
    ? getTrendInsight({
        currentCount,
        trendData,
        gymTimezone: timezone,
        referenceTime: nowInGymTz,
      })
    : null;
  const typicalQuiet = findTypicalWindow(trendData, "quietest");
  const typicalPeak = findTypicalWindow(trendData, "busiest");

  // Past-day facts, only meaningful when the reader has left today.
  const recordedSamples = isToday || isFuture ? [] : data;
  const peakSample = recordedSamples.reduce<ChartReading | null>(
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
    ? dayjs.utc(peakSample.created).format("h:mm a")
    : null;
  const slotKey = (value: string) => {
    const wall = dayjs.utc(value);
    const minute = Math.floor(wall.minute() / 15) * 15;
    return `${wall.format("HH")}:${String(minute).padStart(2, "0")}`;
  };
  const coveredSlots = new Set(
    recordedSamples.map((item) => slotKey(item.created)),
  ).size;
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
    });
  } else if (isFuture) {
    verdict = {
      headline: `Typical ${weekdayName} activity`,
      detail: typicalQuiet
        ? "Actual readings will appear on the day."
        : "Not enough history to identify a quiet hour.",
      quietWindow: typicalQuiet,
      peakWindow: typicalPeak,
    };
  } else {
    verdict = {
      headline: peakSample
        ? `Peak ${peakSample.count.toLocaleString("en-AU")} at ${peakTimeLabel}`
        : `No readings recorded for ${selectedDay.format("MMM D")}`,
      detail:
        [
          dayAverage !== null
            ? `Average ${dayAverage.toLocaleString("en-AU")} members.`
            : null,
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

  const selectedDayLabel = dayjs(`${selectedDateStr}T00:00:00`).format("MMM D");
  const chartDescription = isToday
    ? `Today compared with a typical ${weekdayName}`
    : isFuture
      ? `Typical ${weekdayName} pattern`
      : `${selectedDayLabel} compared with a typical ${weekdayName}`;

  return (
    <div class="flex flex-col w-full gap-4">
      <div class="grid gap-4 lg:grid-cols-[minmax(340px,1fr)_minmax(0,2fr)]">
        <BestTimeVerdict
          racks={liveSnapshot?.squatRacks ?? 0}
          area={areaSize}
          verdict={verdict}
          percentage={isToday ? currentPercentage : null}
          liveCount={isToday ? currentCount : null}
        >
          <button
            class={`grid size-11 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${has(liveSnapshot.gymName) ? "text-red-500 hover:bg-red-500/10" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            aria-label={
              has(liveSnapshot.gymName)
                ? `Remove ${liveSnapshot.gymName} from favourites`
                : `Add ${liveSnapshot.gymName} to favourites`
            }
            aria-pressed={has(liveSnapshot.gymName)}
            onClick={() => toggle(liveSnapshot.gymName)}
          >
            <Heart
              size={20}
              fill={has(liveSnapshot.gymName) ? "currentColor" : "none"}
            />
          </button>
        </BestTimeVerdict>

        <Activity
          data={data}
          trendData={trendData}
          description={chartDescription}
          emptyMessage={
            isFuture
              ? "No typical pattern recorded for this weekday yet."
              : `No member count samples were recorded for ${selectedDayLabel}.`
          }
          insight={
            isToday && !stale && trendInsight
              ? `${trendInsight.charAt(0).toUpperCase()}${trendInsight.slice(1)} right now`
              : null
          }
          live={isToday && !stale}
          quietWindow={verdict.quietWindow}
        />
      </div>
      <WeekPlanner
        selectedDate={selectedDateStr}
        selectDate={selectDate}
        outlook={weekOutlook}
      />
    </div>
  );
}
