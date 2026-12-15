"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useGymDay } from "./GymDay";
import GymContentSkeleton from "./GymContentSkeleton";
import type { GymTrend, TrendSlot } from "@/lib/fetchData";
import type { Gym } from "../gyms/_types";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import DeferredGymChart from "@/app/components/DeferredGymChart";
import BestTimeVerdict from "@/app/components/BestTimeVerdict";
import WeekPlanner, { buildWeekOutlook } from "@/app/components/WeekPlanner";
import { getTrendInsight } from "@/app/components/gym-detail-utils";
import {
  estimatedCapacity,
  findTypicalWindow,
  getTodayVerdict,
  type BestTimeVerdict as Verdict,
} from "@/app/components/best-time";

dayjs.extend(utc);
dayjs.extend(timezone);

type Props = {
  gymName: string;
  today: string;
  timezone: string;
  stale: boolean;
  areaSize: number;
  trendsAll: GymTrend[];
  liveSnapshot: Gym | null;
  snapshotTime: number;
  todayData: Gym[];
  children: ReactNode;
};

function useHistory(gymName: string, today: string, selectedDate: string) {
  const [history, setHistory] = useState<{ date: string; data: Gym[] | null }>();

  useEffect(() => {
    if (selectedDate >= today) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ gym: gymName, date: selectedDate });
    fetch(`/api/db/gym-history?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("History unavailable");
        const data: Gym[] = await response.json();
        if (!controller.signal.aborted) setHistory({ date: selectedDate, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistory({ date: selectedDate, data: null });
      });
    return () => controller.abort();
  }, [gymName, selectedDate, today]);

  return history;
}

function chartData(data: Gym[]) {
  return data.map((item: Gym) => {
    // Convert the database UTC time to the Gym's wall time, then fake UTC
    // so the Chart (which renders in UTC) displays correct wall clock time.
    const gymWallTime = dayjs(item.created).tz(item.timezone);
    const fakeUtcString = gymWallTime.format("YYYY-MM-DDTHH:mm:ss") + "Z";
    return { ...item, created: fakeUtcString };
  });
}

export function GymArchive({ gymName, today }: Pick<Props, "gymName" | "today">) {
  const { selectedDate, selectDate } = useGymDay();
  const yesterday = dayjs(today).subtract(1, "day").format("YYYY-MM-DD");
  const history = useHistory(gymName, today, selectedDate);
  const hasDate = selectedDate < today;
  return (
    <>
      <label className="flex flex-wrap items-center gap-3">
        View a past date
        <input
          type="date"
          className="min-h-11 rounded-lg border bg-background px-3"
          max={yesterday}
          value={hasDate ? selectedDate : ""}
          onChange={(event) => selectDate(event.target.validity.valid && event.target.value ? event.target.value : today)}
        />
      </label>
      {hasDate && (history?.date !== selectedDate ? (
        <p role="status">Loading readings…</p>
      ) : history.data ? (
        <DeferredGymChart
          data={chartData(history.data)}
          description={dayjs(selectedDate).format("D MMMM YYYY")}
          emptyMessage="No readings recorded for this date."
          live={false}
        />
      ) : (
        <p role="alert">Could not load readings for this day.</p>
      ))}
    </>
  );
}

export default function GymDayContent(props: Props) {
  const { selectedDate } = useGymDay();
  const { gymName, today, todayData } = props;
  const history = useHistory(gymName, today, selectedDate);
  if (selectedDate < today && history?.date !== selectedDate) {
    return <GymContentSkeleton />;
  }
  const data = selectedDate === today ? todayData : selectedDate > today ? [] : history?.data;
  if (!data) return <p role="alert">Could not load readings for this day. Try selecting it again later.</p>;
  return <DayView {...props} data={data} />;
}

function DayView({
  today, timezone, stale, areaSize, trendsAll, liveSnapshot, snapshotTime, children, data,
}: Props & { data: Gym[] }) {
  const { selectedDate: selectedDateStr, selectDate } = useGymDay();
  const selectedDay = dayjs(selectedDateStr);
  const isToday = selectedDateStr === today;
  const isFuture = selectedDateStr > today;
  const trendData: TrendSlot[] =
    trendsAll.find((trend) => trend.dayOfWeek === selectedDay.day())?.slots ?? [];

  const currentCount = liveSnapshot?.count ?? null;
  const currentPercentage = liveSnapshot?.percentage ?? null;
  const capacity = estimatedCapacity(areaSize);
  const nowInGymTz = dayjs(snapshotTime).tz(timezone);
  const nowSlotTime = `${nowInGymTz.format("HH")}:${String(
    Math.floor(nowInGymTz.minute() / 15) * 15,
  ).padStart(2, "0")}`;

  const trendInsight = isToday
    ? getTrendInsight({ currentCount, trendData, gymTimezone: timezone, referenceTime: nowInGymTz })
    : null;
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
    });
  } else if (isFuture) {
    verdict = {
      headline: `Typical ${weekdayName} activity`,
      detail: typicalQuiet ? "Actual readings will appear on the day." : "Not enough history to identify a quiet hour.",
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

  const selectedDayLabel = dayjs(`${selectedDateStr}T00:00:00`).format("MMM D");
  const chartDescription = isToday
    ? `Today compared with a typical ${weekdayName}`
    : isFuture
      ? `Typical ${weekdayName} pattern`
      : `${selectedDayLabel} compared with a typical ${weekdayName}`;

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
    selectedDate: selectedDateStr,
    todayDate: today,
  });

  return (
    <div className="flex flex-col w-full gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(340px,1fr)_minmax(0,2fr)]">
        <BestTimeVerdict
          racks={liveSnapshot?.squatRacks ?? 0}
          area={areaSize}
          verdict={verdict}
          percentage={isToday ? currentPercentage : null}
          liveCount={isToday ? currentCount : null}
        >
          {children}
        </BestTimeVerdict>

        <DeferredGymChart
          data={chartData(data)}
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
      <WeekPlanner selectDate={selectDate} outlook={weekOutlook} />
    </div>
  );
}
