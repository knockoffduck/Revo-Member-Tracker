"use client";
import Link from "next/link";
import NationalMap from "./NationalMap";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Users,
} from "lucide-react";
import { useFavorites } from "./gyms/useFavorites";
import { getCrowdLevelMeta } from "./components/CrowdLevelBadge";

import dynamic from "next/dynamic";
import { mainCluster, type ReplayPin } from "@/lib/replay-map";
const AustraliaMap = dynamic(() => import("./AustraliaMap"), {
  ssr: false,
  loading: () => (
    <div className="night-map grid place-items-center">Loading map…</div>
  ),
});
type Props = {
  gyms: ReplayPin[];
  history: Promise<import("@/lib/replay-history").History>;
  initialFavorites: string[];
  isAuthenticated: boolean;
};
const pct = (p?: number | null) => (p == null ? "—" : Math.round(p) + "%");
const level = (p?: number | null) =>
  p == null ? "Unknown" : getCrowdLevelMeta(p).label;
const hourLabel = (n: number) => (n % 12 || 12) + (n < 12 ? "am" : "pm");
export default function Replay({
  gyms: live,
  history,
  initialFavorites,
  isAuthenticated,
}: Props) {
  const [loaded, setLoaded] = useState<{ source: Props["history"]; rows: Awaited<Props["history"]> }>();
  useEffect(() => {
    let active = true;
    history.then(rows => { if (active) setLoaded({ source: history, rows }); });
    return () => { active = false; };
  }, [history]);
  const rows = loaded?.source === history ? loaded.rows : undefined;
  const all = useMemo(() => rows ? live.map(g => rows[g.id]
    ? { ...g, series: [...rows[g.id], g.series[g.series.length - 1]] }
    : g) : live, [live, rows]);
  const { isFavorite, toggleFavorite } = useFavorites({
    initialFavorites,
    isAuthenticated,
  });
  const regions = useMemo(
    () =>
      [...new Set(all.map((g) => g.state))].sort().map((state) => {
        const members = all.filter((g) => g.state === state);
        return { state, members, ...mainCluster(state, members) };
      }),
    [all],
  );
  const home =
    all.find((g) => initialFavorites.includes(g.name)) ??
    all.find((g) => g.name === "Mirrabooka") ??
    all[0];
  const [target, jump] = useState<{ state: string; gym?: string }>({
    state: "",
  });
  const [id, setId] = useState(home.id);
  const [slot, setSlot] = useState<number | null>(null);
  const region = regions.find((r) => r.state === target.state);
  const gyms = region?.members ?? all;
  const picked = gyms.find((g) => g.id === id) ?? gyms[0];
  const { time, date, zone } = picked;
  const now = picked.series.length - 1;
  const hour = slot == null || slot >= now ? now : slot;
  function select(id: string) {
    const gym = all.find((g) => g.id === id);
    if (!gym) return;
    if (gym.state !== picked.state) setSlot(null);
    setId(id);
    jump({ state: gym.state, gym: id });
  }
  function chooseState(state: string) {
    const r = regions.find((r) => r.state === state);
    if (!r) return;
    const first =
      r.points.find((g) => isFavorite(g.name)) ??
      r.points.find((g) => g.name === "Mirrabooka") ??
      r.points[0];
    setId(first.id);
    setSlot(null);
    jump({ state });
  }
  function changeHour(next: number | null) {
    if (!region) jump({ state: picked.state, gym: picked.id });
    setSlot(next);
  }
  const timeline = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = timeline.current;
    const selected = track?.children[hour] as HTMLElement | undefined;
    if (track && selected)
      track.scrollLeft =
        selected.offsetLeft - (track.clientWidth - selected.offsetWidth) / 2;
  }, [hour, rows]);
  const current = picked.series[hour],
    p = current?.percentage;
  const label = hour === now ? time : hourLabel(hour);
  const ranked = useMemo(() => gyms
    .flatMap((g) => {
      if (hour === now && g.closed) return [];
      const value =
        g.series[hour === now ? g.series.length - 1 : hour]?.percentage;
      return value == null ? [] : [{ g, value }];
    })
    .sort((a, b) => a.value - b.value), [gyms, hour, now]);
  const leaders = ranked.slice(0, 4);
  const quiet = ranked.filter(({ value }) => level(value) === "Quiet").length;
  const best = leaders[0];
  const max = Math.max(1, ...picked.series.map((r) => r?.count ?? 0));
  const favorite = isFavorite(picked.name);
  return (
    <div className="tracker signal hybrid replay">
      <div className="replay-view">
        <header className="crowd-summary">
          <div>
            <p>
              {region?.state ?? "Australia"} · {hour === now ? "Latest readings" : label + " " + zone + " average"}
            </p>
            <h1>
              {best ? (
                <>
                  <strong>{quiet}</strong> of {ranked.length}{" "}
                  {ranked.length === 1 ? "gym is" : "gyms are"} quiet
                </>
              ) : "No occupancy readings"}
            </h1>
          </div>
          {best && (
            <button onClick={() => select(best.g.id)}>
              <span>Quietest</span> {best.g.name} · {pct(best.value)}
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
        </header>
        <nav className="map-regions" aria-label="Jump to a state">
          <button
            aria-pressed={!region}
            onClick={() => {
              jump({ state: "" });
              setSlot(null);
            }}
          >
            Australia <small>{all.length}</small>
          </button>
          {regions.map((r) => (
            <button
              key={r.state}
              aria-pressed={r === region}
              onClick={() => chooseState(r.state)}
            >
              {r.state} {r.city && <span>{r.city}</span>}{" "}
              <small>{r.members.length}</small>
            </button>
          ))}
        </nav>
        <div className="replay-body">
          <section className="replay-map">
            {region ? (
              <AustraliaMap
                gyms={gyms}
                picked={picked}
                target={target}
                pick={select}
                hour={hour === now ? null : hour}
              />
            ) : (
              <NationalMap
                regions={regions}
                active={picked.state}
                choose={chooseState}
              />
            )}
            <div className="map-key">
              <Users size={17} />
              {region ? "Members · " + label + " " + zone : "Gyms by state"}
              {hour !== now && " average"}
            </div>
          </section>
          <section className="replay-stats">
            <div className="title">
              <label className="gym-picker">
                <select
                  aria-label="Select a gym"
                  value={picked.id}
                  onChange={(e) => select(e.target.value)}
                >
                  {gyms.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={18} />
              </label>
              <button
                className="save"
                aria-label={"Favourite " + picked.name}
                aria-pressed={favorite}
                onClick={() => toggleFavorite(picked.name)}
              >
                <Heart fill={favorite ? "currentColor" : "none"} />
              </button>
            </div>
            <div className="moment">
              <strong>{pct(p)}</strong>
              <span className={"status " + level(p).toLowerCase()}>
                {level(p)}
              </span>
            </div>
            <p>
              {picked.closed && hour === now
                ? "Closed · Latest recorded count"
                : current
                  ? current.count +
                    " members · " +
                    (hour === now ? "Latest count" : label + " average")
                  : "No reading for this hour"}
            </p>
            <Link
              className="primary"
              href={"/gyms/" + encodeURIComponent(picked.name)}
            >
              Gym details <ArrowUpRight size={17} />
            </Link>
            <h2>
              {region
                ? "Quietest in " + region.state + " at " + label
                : "Quietest across Australia"}
            </h2>
            <div className="leaders">
              {leaders.length ? (
                leaders.map(({ g, value }) => (
                  <button
                    key={g.id}
                    className={level(value).toLowerCase()}
                    aria-pressed={g === picked}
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
        <section className="time-panel">
          <div className="time-title">
            <h2>
              {picked.name} {date} · {zone}
            </h2>
            <div className="stepper">
              <button
                aria-label="Previous hour"
                disabled={!hour || !rows?.[picked.id]}
                onClick={() => changeHour(hour - 1)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">{label}</span>
              <button
                aria-label="Next hour"
                disabled={hour === now}
                onClick={() => changeHour(hour + 1 === now ? null : hour + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          {!rows?.[picked.id] && (
            <small role="status">{rows ? "Hourly history unavailable" : "Loading hourly history…"}</small>
          )}
          <div
            ref={timeline}
            className="timeline"
            role="group"
            aria-label="Hourly member averages and latest count"
          >
            {Array.from({ length: 24 }, (_, i) => {
              const r = picked.series[i];
              if (i > now)
                return (
                  <div className="pending-hour" aria-hidden="true" key={i}>
                    <span />
                    <small>{hourLabel(i)}</small>
                  </div>
                );
              const t = i === now ? "Now" : hourLabel(i);
              return (
                <button
                  key={i}
                  aria-label={
                    t + ", " + (r ? r.count + " members" : "no reading")
                  }
                  disabled={i !== now && !rows?.[picked.id]}
                  aria-pressed={hour === i}
                  onClick={() => changeHour(i === now ? null : i)}
                >
                  <span
                    data-count={r?.count ?? "—"}
                    style={{
                      height: r
                        ? Math.max(4, (r.count / max) * 68) + "%"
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
  );
}
