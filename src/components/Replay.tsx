import "../styles/map.css";
import "../styles/replay.css";
import { createStore, reconcile } from "solid-js/store";
import { refreshLive } from "./live";
import {
  mergeReplayPins,
  type CompactReplayPayload,
} from "../lib/replay-poll";
import Stale from "./StaleDataBanner";
import type { DataFreshness } from "../lib/fetchData";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Users,
} from "lucide-solid";
import {
  createMemo,
  createSignal,
  createEffect,
  lazy,
  on,
  onMount,
  onCleanup,
  Suspense,
} from "solid-js";
import NationalMap from "./NationalMap";
import { mainCluster, type ReplayPin } from "../lib/replay-map";
import {
  expandReplayPins,
  type CompactReplayPin,
} from "../lib/replay-props";
import { getCrowdLevelMeta } from "./crowd-level";
import { favorites } from "./favorites";
const StateOverview = lazy(() => import("./StateOverview"));
const AustraliaMap = lazy(() => import("./AustraliaMap"));
const pct = (p?: number | null) => (p == null ? "—" : Math.round(p) + "%");
const level = (p?: number | null) =>
  p == null ? "Unknown" : getCrowdLevelMeta(p).label;
const hourLabel = (n: number) => (n % 12 || 12) + (n < 12 ? "am" : "pm");

export default function Replay(initial: {
  all: CompactReplayPin[];
  freshness: DataFreshness;
}) {
  const [live, apply] = createStore({
    all: expandReplayPins(initial.all),
    freshness: initial.freshness,
  });
  let loadingFull = false;
  async function reloadFull() {
    if (loadingFull) return;
    loadingFull = true;
    try {
      const response = await fetch("/live.json?replay", {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return;
      const full: { all: ReplayPin[]; freshness: DataFreshness } =
        await response.json();
      if (full.all.length) apply(reconcile(full));
    } catch {
      // Keep the compact readings already on screen.
    } finally {
      loadingFull = false;
    }
  }
  type ReplayPoll =
    | CompactReplayPayload
    | { changed: false; freshness: DataFreshness };
  refreshLive<ReplayPoll>(
    () =>
      "/live.json?replay&current=1" +
      (live.freshness.updatedAt
        ? "&since=" + encodeURIComponent(live.freshness.updatedAt)
        : ""),
    (data) => {
      if (!("all" in data)) {
        apply({ freshness: data.freshness });
        return;
      }
      if (!data.all.length) throw Error("No readings");
      const merged = mergeReplayPins(live.all, data);
      if (!merged) {
        void reloadFull();
        return;
      }
      apply(reconcile({ all: merged, freshness: data.freshness }));
    },
  );
  const all = () => live.all;
  const { has: isFavorite, toggle: toggleFavorite, names } = favorites();
  const regions = createMemo(() =>
    [...new Set(all().map((g) => g.state))].sort().map((state) => {
      const members = all().filter((g) => g.state === state);
      return { state, members, ...mainCluster(state, members) };
    }),
  );
  const home = all().find((g) => g.name === "Mirrabooka") ?? all()[0];
  const [target, jump] = createSignal<{ state: string; gym?: string }>({
    state: "",
  });
  const [streetState, setStreetState] = createSignal<string | null>(null);
  const [id, setId] = createSignal(home.id);
  const [slot, setSlot] = createSignal<number | null>(null);
  onMount(() => {
    const first = all().find((g) => names().includes(g.name));
    if (first) setId(first.id);
  });
  onMount(() => {
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    if (connection?.saveData) return;
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const warm = () => {
      void import("./StateOverview").catch(() => {});
    };
    const schedule = () => {
      if (typeof requestIdleCallback === "function") {
        idle = requestIdleCallback(warm, { timeout: 1000 });
      } else {
        timer = setTimeout(warm, 800);
      }
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    onCleanup(() => {
      window.removeEventListener("load", schedule);
      if (idle !== undefined) cancelIdleCallback(idle);
      if (timer !== undefined) clearTimeout(timer);
    });
  });
  const region = createMemo(() =>
    regions().find((r) => r.state === target().state),
  );
  createEffect(
    on(
      () => region()?.state ?? "",
      () => setStreetState(null),
    ),
  );
  const gyms = createMemo(() => region()?.members ?? all());
  const picked = createMemo(
    () => gyms().find((g) => g.id === id()) ?? gyms()[0],
  );
  const now = () => picked().series.length - 1;
  const hour = () => Math.min(slot() ?? now(), now());
  function select(id: string) {
    const gym = all().find((g) => g.id === id);
    if (!gym) return;
    if (gym.state !== picked().state) setSlot(null);
    setId(id);
    jump({ state: gym.state, gym: id });
  }
  function chooseState(state: string) {
    const r = regions().find((r) => r.state === state);
    if (!r) return;
    setId(
      (
        r.points.find((g) => isFavorite(g.name)) ??
        r.points.find((g) => g.name === "Mirrabooka") ??
        r.points[0]
      ).id,
    );
    setSlot(null);
    jump({ state });
  }
  function changeHour(next: number | null) {
    if (!region()) jump({ state: picked().state, gym: picked().id });
    setSlot(next);
  }
  let timeline!: HTMLDivElement;
  createEffect(() => {
    const selected = timeline.children[hour()] as HTMLElement;
    if (selected)
      timeline.scrollLeft =
        selected.offsetLeft - (timeline.clientWidth - selected.offsetWidth) / 2;
  });
  const hasHistory = () =>
    now() === 0 || picked().series.slice(0, -1).some(Boolean);
  const current = () => picked().series[hour()];
  const label = () => (hour() === now() ? picked().time : hourLabel(hour()));
  const ranked = createMemo(() =>
    gyms()
      .flatMap((g) => {
        if (hour() === now() && g.closed) return [];
        const value =
          g.series[hour() === now() ? g.series.length - 1 : hour()]?.percentage;
        return value == null ? [] : [{ g, value }];
      })
      .sort((a, b) => a.value - b.value),
  );
  const leaders = () => ranked().slice(0, 4);
  const quiet = () =>
    ranked().filter(({ value }) => level(value) === "Quiet").length;
  const best = () => leaders()[0];
  const max = createMemo(() =>
    Math.max(1, ...picked().series.map((r) => r?.count ?? 0)),
  );
  const favorite = () => isFavorite(picked().name);
  return (
    <>
      <Stale freshness={live.freshness} />
      <div class="tracker signal hybrid replay">
        <div class="replay-view">
          <header class="crowd-summary">
            <div>
              <p>
                {region()?.state ?? "Australia"} ·{" "}
                {hour() === now()
                  ? "Latest readings"
                  : label() + " " + picked().zone + " average"}
              </p>
              <h1>
                {best() ? (
                  <>
                    <strong>{quiet()}</strong> of {ranked().length}{" "}
                    {ranked().length === 1 ? "gym is" : "gyms are"} quiet
                  </>
                ) : (
                  "No occupancy readings"
                )}
              </h1>
            </div>
            {best() && (
              <button onClick={() => select(best().g.id)}>
                <span>Quietest</span> {best().g.name} · {pct(best().value)}
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
          </header>
          <nav class="map-regions" aria-label="Jump to a state">
            <button
              aria-pressed={!region()}
              onClick={() => {
                jump({ state: "" });
                setSlot(null);
              }}
            >
              Australia <small>{all().length}</small>
            </button>
            {regions().map((r) => (
              <button
                aria-pressed={r.state === region()?.state}
                onPointerEnter={() => void import("./StateOverview")}
                onFocus={() => void import("./StateOverview")}
                onPointerDown={() => void import("./StateOverview")}
                onClick={() => chooseState(r.state)}
              >
                {r.state} {r.city && <span>{r.city}</span>}{" "}
                <small>{r.members.length}</small>
              </button>
            ))}
          </nav>
          <div class="replay-body">
            <section class="replay-map">
              {region() ? (
                streetState() === region()?.state ? (
                  <AustraliaMap
                    gyms={gyms()}
                    picked={picked()}
                    target={target()}
                    pick={select}
                    hour={hour() === now() ? null : hour()}
                    autoStreets
                  />
                ) : (
                  <Suspense
                    fallback={
                      <div class="state-overview" aria-hidden="true" />
                    }
                  >
                    <StateOverview
                      gyms={gyms()}
                      picked={picked()}
                      target={target()}
                      pick={select}
                      hour={hour() === now() ? null : hour()}
                      onShowStreets={() =>
                        setStreetState(region()?.state ?? null)
                      }
                      onPrefetchStreets={() => {
                        if (
                          (
                            navigator as Navigator & {
                              connection?: { saveData?: boolean };
                            }
                          ).connection?.saveData
                        )
                          return;
                        void import("./AustraliaMap")
                          .then(() => import("./street-map"))
                          .catch(() => {});
                      }}
                    />
                  </Suspense>
                )
              ) : (
                <NationalMap
                  regions={regions()}
                  active={picked().state}
                  choose={chooseState}
                />
              )}
              <div class="map-key">
                <Users size={17} />
                {region()
                  ? "Members · " + label() + " " + picked().zone
                  : "Gyms by state"}
                {hour() !== now() && " average"}
              </div>
            </section>
            <section class="replay-stats">
              <div class="title">
                <label class="gym-picker">
                  <select
                    aria-label="Select a gym"
                    value={picked().id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {gyms().map((g) => (
                      <option value={g.id} selected={g.id === picked().id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={18} />
                </label>
                <button
                  class="save"
                  aria-label={"Favourite " + picked().name}
                  aria-pressed={favorite()}
                  onClick={() => toggleFavorite(picked().name)}
                >
                  <Heart fill={favorite() ? "currentColor" : "none"} />
                </button>
              </div>
              <div class="moment">
                <strong>{pct(current()?.percentage)}</strong>
                <span
                  class={"status " + level(current()?.percentage).toLowerCase()}
                >
                  {level(current()?.percentage)}
                </span>
              </div>
              <p>
                {picked().closed && hour() === now()
                  ? "Closed · Latest recorded count"
                  : current()
                    ? current()!.count +
                      " members · " +
                      (hour() === now() ? "Latest count" : label() + " average")
                    : "No reading for this hour"}
              </p>
              <a
                class="primary"
                href={"/gyms/" + encodeURIComponent(picked().name)}
                data-astro-prefetch="hover"
              >
                Gym details <ArrowUpRight size={17} />
              </a>
              <h2>
                {region()
                  ? "Quietest in " + region()!.state + " at " + label()
                  : "Quietest across Australia"}
              </h2>
              <div class="leaders">
                {leaders().length ? (
                  leaders().map(({ g, value }) => (
                    <button
                      class={level(value).toLowerCase()}
                      aria-pressed={g.id === picked().id}
                      onClick={() => select(g.id)}
                    >
                      <span>{g.name}</span>
                      <strong>{pct(value)}</strong>
                      <ChevronRight size={15} />
                    </button>
                  ))
                ) : (
                  <p>No occupancy readings</p>
                )}
              </div>
            </section>
          </div>
          <section class="time-panel">
            <div class="time-title">
              <h2>
                {picked().name} {picked().date} · {picked().zone}
              </h2>
              <div class="stepper">
                <button
                  aria-label="Previous hour"
                  disabled={!hour() || !hasHistory()}
                  onClick={() => changeHour(hour() - 1)}
                >
                  <ChevronLeft />
                </button>
                <span aria-live="polite">{label()}</span>
                <button
                  aria-label="Next hour"
                  disabled={hour() === now()}
                  onClick={() =>
                    changeHour(hour() + 1 === now() ? null : hour() + 1)
                  }
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
            {!hasHistory() && (
              <small role="status">Hourly history unavailable</small>
            )}
            <div
              ref={timeline}
              class="timeline"
              role="group"
              aria-label="Hourly member averages and latest count"
            >
              {Array.from({ length: 24 }, (_, i) => {
                const r = picked().series[i];
                if (i > now())
                  return (
                    <div class="pending-hour" aria-hidden="true">
                      <span />
                      <small>{hourLabel(i)}</small>
                    </div>
                  );
                const t = i === now() ? "Now" : hourLabel(i);
                return (
                  <button
                    aria-label={
                      t + ", " + (r ? r.count + " members" : "no reading")
                    }
                    disabled={i !== now() && !hasHistory()}
                    aria-pressed={hour() === i}
                    onClick={() => changeHour(i === now() ? null : i)}
                  >
                    <span
                      data-count={r?.count ?? "—"}
                      style={{
                        height: r
                          ? Math.max(4, (r.count / max()) * 68) + "%"
                          : "1px",
                      }}
                    />
                    <small>{t}</small>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
