import { createSignal, Show } from "solid-js";
import { ChevronLeft, ChevronRight } from "lucide-solid";
import dayjs from "dayjs";
import type { Gym } from "../app/gyms/_types";
import type { ChartReading, GymTrend, DataFreshness } from "../lib/fetchData";
import { favorites } from "./favorites";
import Day from "./Day";
import Stale from "./StaleDataBanner";
import FloorPlan from "./FloorPlan";
import type { WeekDayOutlook } from "./WeekPlanner";

type Props = {
  gym: Gym;
  today: string;
  now: number;
  rows: ChartReading[];
  trends: GymTrend[];
  week: WeekDayOutlook[];
  freshness: DataFreshness;
  floorPlan?: string;
};
import { refreshLive } from "./live";
import { createStore } from "solid-js/store";
export default function Detail(initial: Props) {
  const [p, update] = createStore({ ...initial });
  const { has, toggle } = favorites();
  const [date, setDate] = createSignal(p.today);
  const [view, setView] = createSignal<
    { date: string; rows: ChartReading[] } | undefined
  >({ date: p.today, rows: p.rows });
  const [failed, setFailed] = createSignal(false);
  const saved = new Map<string, { expires: number; rows: ChartReading[] }>();
  const day = () => dayjs(date());
  const shift = (delta: number) => day().add(delta, "day").format("YYYY-MM-DD");
  const last = dayjs(p.today).add(7, "day").format("YYYY-MM-DD");
  refreshLive<Omit<Props, "week" | "floorPlan">>(
    "/live.json?gym=" + encodeURIComponent(p.gym.gymId),
    (data) => {
      if (data.today !== p.today) {
        if (date() === p.today) location.reload();
        return;
      }
      const changed =
        data.freshness.updatedAt !== p.freshness.updatedAt ||
        data.freshness.stale !== p.freshness.stale;
      update(data);
      if (changed && date() === p.today)
        setView({ date: data.today, rows: data.rows });
    },
  );
  let request = 0;
  async function select(d: string) {
    if (d > last) return;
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
      const r = await fetch(
        "/history/" + encodeURIComponent(p.gym.gymId) + "/" + d,
      );
      if (!r.ok) throw Error();
      const rows: ChartReading[] = await r.json();
      if (saved.size >= 16) saved.delete(saved.keys().next().value!);
      saved.set(d, { rows, expires: Date.now() + 60000 });
      if (request === key) setView({ date: d, rows });
    } catch {
      if (request === key) setFailed(true);
    }
  }
  const arrow =
    "inline-flex items-center justify-center h-11 w-11 shrink-0 rounded-lg border border-border/70 bg-background p-0 hover:bg-muted disabled:opacity-40";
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
            onClick={() => select(shift(-1))}
            aria-label={
              "View " + day().subtract(1, "day").format("D MMMM YYYY")
            }
          >
            <ChevronLeft size={16} />
          </button>
          <div class="min-w-0 text-center">
            <p class="text-sm font-semibold">
              {date() === p.today ? "Today" : day().format("ddd, D MMM YYYY")}
            </p>
            <p class="text-xs text-muted-foreground">
              {date() === p.today ? day().format("D MMM YYYY, ") : ""}
              {p.gym.timezone.split("/").pop()?.replaceAll("_", " ")} time
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-1.5">
            {date() !== p.today && (
              <button
                class="h-11 rounded-lg bg-secondary px-3 text-sm font-medium"
                onClick={() => select(p.today)}
              >
                Today
              </button>
            )}
            <button
              class={arrow}
              disabled={date() >= last}
              onClick={() => select(shift(1))}
              aria-label={"View " + day().add(1, "day").format("D MMMM YYYY")}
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
            <p role="status">Loading readings…</p>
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
            weekOutlook={p.week}
            selectDate={select}
            has={has}
            toggle={toggle}
          />
        )}
      </Show>
    </>
  );
}
