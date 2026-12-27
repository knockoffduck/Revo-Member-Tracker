import { createMemo, createSignal, Show } from "solid-js";
import { ChevronLeft, ChevronRight } from "lucide-solid";
import type { Gym } from "../app/gyms/_types";
import { addDays, dateOnlyDayOfWeek, formatDateOnly } from "../lib/date-only";
import type { ChartReading, GymTrend, DataFreshness } from "../lib/fetchData";
import {
  expandGymTrends,
  type CompactGymTrend,
} from "../lib/trend-props";
import { favorites } from "./favorites";
import Day from "./Day";
import DayPlaceholder from "./DayPlaceholder";
import Stale from "./StaleDataBanner";
import FloorPlan from "./FloorPlan";
import { buildWeekOutlook } from "./WeekPlanner";
import { estimatedCapacity } from "./best-time";

type Props = {
  gym: Gym;
  today: string;
  now: number;
  rows: ChartReading[];
  rowsHash?: string;
  trends: CompactGymTrend[];
  trendsHash?: string;
  freshness: DataFreshness;
  floorPlan?: string;
};
import { refreshLive } from "./live";
import { createStore } from "solid-js/store";
export default function Detail(initial: Props) {
  const [p, update] = createStore({
    ...initial,
    trends: expandGymTrends(initial.trends),
  });
  const { has, toggle } = favorites();
  const [date, setDate] = createSignal(p.today);
  const [view, setView] = createSignal<
    { date: string; rows: ChartReading[] } | undefined
  >({ date: p.today, rows: p.rows });
  const [failed, setFailed] = createSignal(false);
  const saved = new Map<string, { expires: number; rows: ChartReading[] }>();
  const shift = (delta: number) => addDays(date(), delta);
  const last = () => addDays(p.today, 6);
  const week = createMemo(() => {
    const { today, gym, trends } = p;
    const upcoming = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i);
      return {
        dow: dateOnlyDayOfWeek(date),
        date,
        dayLabel: formatDateOnly(date, "weekdayShort"),
        dateLabel: formatDateOnly(date, "monthDay"),
      };
    });
    return buildWeekOutlook({
      trends,
      capacity: estimatedCapacity(gym.areaSize),
      upcoming,
      todayDate: today,
    });
  });
  let knownRowsHash = initial.rowsHash;
  let knownTrendsHash = initial.trendsHash;
  refreshLive<
    Omit<Props, "floorPlan" | "rows" | "rowsHash" | "trends"> & {
      rows?: ChartReading[];
      rowsHash?: string;
      trends?: GymTrend[];
      trendsHash?: string;
    }
  >(
    () =>
      "/live.json?gym=" +
      encodeURIComponent(p.gym.gymId) +
      (knownRowsHash
        ? "&rowsHash=" + encodeURIComponent(knownRowsHash)
        : "") +
      (knownTrendsHash
        ? "&trendsHash=" + encodeURIComponent(knownTrendsHash)
        : ""),
    (data) => {
      const { rows, rowsHash, trends, trendsHash, ...rest } = data;
      const rollover = data.today !== p.today;
      const followingToday = date() === p.today;
      const changed =
        data.freshness.updatedAt !== p.freshness.updatedAt ||
        data.freshness.stale !== p.freshness.stale;
      update(rest);
      if (rows) update("rows", rows);
      if (rowsHash) knownRowsHash = rowsHash;
      if (trends) update("trends", trends);
      if (trendsHash) knownTrendsHash = trendsHash;
      if (rollover && followingToday) void select(data.today);
      else if (rollover || (changed && date() >= p.today)) void select(date());
    },
    () => {
      const selected = date();
      if (selected >= p.today) return;
      const key = ++request;
      return load(selected).then(
        (rows) => {
          if (request === key) setView({ date: selected, rows });
          return true;
        },
        () => {
          if (request === key) setFailed(true);
          return false;
        },
      );
    },
  );
  const fetching = new Map<string, Promise<ChartReading[]>>();
  function load(d: string) {
    const existing = fetching.get(d);
    if (existing) return existing;
    const task = fetch(
      "/history/" + encodeURIComponent(p.gym.gymId) + "/" + d,
      { signal: AbortSignal.timeout(8000) },
    )
      .then(async (response) => {
        if (!response.ok) throw Error("Could not load history");
        const rows: ChartReading[] = await response.json();
        if (saved.size >= 16) saved.delete(saved.keys().next().value!);
        saved.set(d, { rows, expires: Date.now() + 60000 });
        return rows;
      })
      .finally(() => fetching.delete(d));
    fetching.set(d, task);
    return task;
  }
  function warm(d: string) {
    if (d < p.today && (saved.get(d)?.expires ?? 0) <= Date.now())
      void load(d).catch(() => {});
  }
  let request = 0;
  async function select(d: string) {
    if (d > last()) return;
    const key = ++request;
    setDate(d);
    setFailed(false);
    if (d >= p.today) {
      setView({ date: d, rows: d === p.today ? p.rows : [] });
      return;
    }
    const cached = saved.get(d);
    if (cached && cached.expires > Date.now()) {
      setView({ date: d, rows: cached.rows });
      return;
    }
    setView(undefined);
    try {
      const rows = await load(d);
      if (request === key) setView({ date: d, rows });
    } catch {
      if (request === key) setFailed(true);
    }
  }
  const arrow =
    "inline-flex items-center justify-center h-11 w-11 shrink-0 rounded-lg border border-border/70 bg-background p-0 text-xs font-medium shadow-sm hover:bg-accent hover:text-accent-foreground disabled:opacity-40";
  return (
    <>
      <header class="flex flex-col justify-between gap-4 py-5 sm:py-7 md:flex-row md:items-center">
        <div class="flex flex-wrap items-center justify-between gap-4 md:justify-start">
          <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">
            {p.gym.gymName}
          </h1>
          {p.floorPlan && (
            <FloorPlan gymName={p.gym.gymName} src={p.floorPlan} />
          )}
        </div>
        <div class="flex items-center justify-between gap-2 md:gap-4">
          <button
            class={arrow}
            onPointerEnter={() => warm(shift(-1))}
            onPointerDown={() => warm(shift(-1))}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible"))
                warm(shift(-1));
            }}
            onClick={() => select(shift(-1))}
            aria-label={
              "View " + formatDateOnly(addDays(date(), -1), "dayMonthYear")
            }
          >
            <ChevronLeft size={16} />
          </button>
          <div class="min-w-0 text-center">
            <p class="text-sm font-semibold">
              {date() === p.today
                ? "Today"
                : formatDateOnly(date(), "weekdayDate")}
            </p>
            <p class="text-xs text-muted-foreground">
              {date() === p.today
                ? formatDateOnly(date(), "dayMonthYear") + ", "
                : ""}
              {p.gym.timezone.split("/").pop()?.replaceAll("_", " ")} time
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            {date() !== p.today && (
              <button
                class="h-11 rounded-lg bg-secondary px-3 text-sm font-medium text-secondary-foreground shadow-sm hover:bg-secondary/80"
                onClick={() => select(p.today)}
              >
                Today
              </button>
            )}
            <button
              class={arrow}
              disabled={date() >= last()}
              onPointerEnter={() => warm(shift(1))}
              onPointerDown={() => warm(shift(1))}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible"))
                  warm(shift(1));
              }}
              onClick={() => select(shift(1))}
              aria-label={
                "View " + formatDateOnly(addDays(date(), 1), "dayMonthYear")
              }
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </header>
      <Stale
        freshness={p.freshness}
        className="mx-auto mb-4 w-full max-w-2xl"
      />
      <Show
        keyed
        when={view()}
        fallback={
          failed() ? (
            <p role="alert">
              Could not load readings for this day. Try selecting it again
              later.
            </p>
          ) : (
            <DayPlaceholder />
          )
        }
      >
        {(v) => (
          <Day
            today={p.today}
            liveSnapshot={p.gym}
            snapshotTime={p.now}
            stale={p.freshness.stale}
            selectedDateStr={v.date}
            data={v.rows}
            trendsAll={p.trends}
            weekOutlook={week()}
            selectDate={select}
            has={has}
            toggle={toggle}
          />
        )}
      </Show>
    </>
  );
}
