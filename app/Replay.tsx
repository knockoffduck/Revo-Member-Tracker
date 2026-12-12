"use client";
import Link from "next/link";
import { useState, useRef, useEffect, type CSSProperties } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  LocateFixed,
  Minus,
  Plus,
  Users,
} from "lucide-react";
import { useFavorites } from "./gyms/useFavorites";
import { getCrowdLevelMeta } from "./components/CrowdLevelBadge";

type Reading = { count: number; percentage: number | null };
type Pin = {
  id: string;
  name: string;
  x: number;
  y: number;
  series: (Reading | null)[];
};
type Props = {
  gyms: Pin[];
  time: string;
  date: string;
  initialFavorites: string[];
  isAuthenticated: boolean;
};
const pct = (p?: number | null) => (p == null ? "—" : Math.round(p) + "%");
const level = (p?: number | null) =>
  p == null ? "Unknown" : getCrowdLevelMeta(p).label;
const hourLabel = (n: number) => (n % 12 || 12) + (n < 12 ? "am" : "pm");
const labels = [
  ["Perth", 0.562, 0.848],
  ["Indian Ocean", 0.093, 0.55],
  ["City Beach", 0.257, 0.762],
  ["Duncraig", 0.315, 0.295],
  ["Stirling", 0.411, 0.544],
  ["Wangara", 0.442, 0.111],
  ["Bayswater", 0.729, 0.676],
  ["Whiteman", 0.827, 0.32],
  ["Guildford", 0.895, 0.593],
  ["Landsdale", 0.58, 0.196],
  ["Dianella", 0.595, 0.574],
  ["Wembley", 0.424, 0.749],
  ["Sorrento", 0.238, 0.265],
  ["Ballajura", 0.66, 0.324],
  ["Belmont", 0.784, 0.805],
  ["Subiaco", 0.451, 0.829],
  ["Noranda", 0.667, 0.494],
  ["Ellenbrook", 0.883, 0.079],
  ["Carine", 0.306, 0.395],
  ["Inglewood", 0.632, 0.684],
  ["Nollamara", 0.511, 0.513],
] as const;

function PerthMap({
  zoom,
  setZoom,
  gyms,
  picked,
  pick,
  hour,
}: {
  zoom: number;
  setZoom: (zoom: number) => void;
  gyms: Pin[];
  picked: Pin;
  pick: (gym: Pin) => void;
  hour: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ w: 800, h: 606 });

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    moved: boolean;
  } | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);
  const width = Math.max(size.w, size.h * 1.246) * zoom,
    height = width / 1.246;
  const clamp = (offset: number, limit: number) =>
    Math.min(0, Math.max(limit, offset));
  const left = clamp(size.w / 2 - width * picked.x + pan.x, size.w - width);
  const top = clamp(size.h / 2 - height * picked.y + pan.y, size.h - height);
  function changeZoom(value: number) {
    setZoom(value);
    setPan({ x: 0, y: 0 });
  }
  return (
    <div
      className="night-map"
      ref={viewport}
      role="group"
      aria-label="Perth gyms, approximate positions"
      onPointerDown={(e) => {
        if (
          !e.isPrimary ||
          e.button !== 0 ||
          !(e.target as Element).closest(".terrain")
        )
          return;
        drag.current = { x: e.clientX, y: e.clientY, left, top, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !e.isPrimary) return;
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 5) return;
        d.moved = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPan({
          x: d.left + dx - size.w / 2 + width * picked.x,
          y: d.top + dy - size.h / 2 + height * picked.y,
        });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
    >
      <div className="terrain" style={{ width, height, left, top }}>
        {labels.map(([name, x, y], i) =>
          gyms.some(
            (g) =>
              Math.abs(g.x - x) * width < 75 && Math.abs(g.y - y) * height < 39,
          ) ? null : (
            <span
              key={name}
              aria-hidden
              className={"district d" + i}
              style={{ left: x * 100 + "%", top: y * 100 + "%" }}
            >
              {name}
            </span>
          ),
        )}
        {gyms.map((g) => {
          const r = g.series[hour],
            label =
              g.name +
              " · " +
              (r ? r.count + " members · " + pct(r.percentage) : "No reading");
          return (
            <button
              key={g.id}
              className={"marker " + level(r?.percentage).toLowerCase()}
              style={
                {
                  left: g.x * 100 + "%",
                  top: g.y * 100 + "%",
                  "--size": Math.min(68, 32 + (r?.count ?? 0) * 0.34) + "px",
                } as CSSProperties
              }
              aria-pressed={picked === g}
              title={label}
              aria-label={label}
              onClick={() => {
                setPan({ x: 0, y: 0 });
                pick(g);
              }}
            >
              <span>{r?.count ?? "—"}</span>
            </button>
          );
        })}
      </div>
      <div className="map-tools">
        <button
          aria-label="Zoom in"
          disabled={zoom >= 3}
          onClick={() => changeZoom(zoom + 0.5)}
        >
          <Plus size={18} />
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => changeZoom(zoom - 0.5)}
        >
          <Minus size={18} />
        </button>
        <button aria-label="Reset map view" onClick={() => changeZoom(1)}>
          <LocateFixed size={18} />
        </button>
      </div>
      <div className="credit">
        OpenFreeMap · OpenMapTiles ·{" "}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
      </div>
    </div>
  );
}

export default function Replay({
  gyms,
  time,
  date,
  initialFavorites,
  isAuthenticated,
}: Props) {
  const { isFavorite, toggleFavorite } = useFavorites({
    initialFavorites,
    isAuthenticated,
  });
  const [zoom, setZoom] = useState(1);
  const [id, select] = useState("");
  const picked =
    gyms.find((g) => g.id === id) ??
    gyms.find((g) => initialFavorites.includes(g.name)) ??
    gyms.find((g) => g.name === "Mirrabooka") ??
    gyms[0];
  const [slot, setSlot] = useState<number | null>(null);
  const now = picked.series.length - 1,
    hour = slot == null || slot >= now ? now : slot;
  const timeline = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = timeline.current;
    const selected = track?.children[hour] as HTMLElement | undefined;
    if (track && selected)
      track.scrollLeft =
        selected.offsetLeft - (track.clientWidth - selected.offsetWidth) / 2;
  }, [hour]);
  const current = picked.series[hour],
    p = current?.percentage;
  const label = hour === now ? time : hourLabel(hour);
  const leaders = gyms
    .flatMap((g) => {
      const value = g.series[hour]?.percentage;
      return value == null ? [] : [{ g, value }];
    })
    .sort((a, b) => a.value - b.value)
    .slice(0, 4);
  const max = Math.max(1, ...picked.series.map((r) => r?.count ?? 0));
  const favorite = isFavorite(picked.name);
  return (
    <div className="tracker signal hybrid replay">
      <div className="replay-view">
        <div className="replay-body">
          <section className="replay-map">
            <PerthMap
              key={picked.id}
              zoom={zoom}
              setZoom={setZoom}
              gyms={gyms}
              picked={picked}
              pick={(g) => select(g.id)}
              hour={hour}
            />
            <div className="map-key">
              <Users size={17} />
              Members · {label}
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
              {current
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
            <h2>Quietest at {label}</h2>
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
            <h1>
              {picked.name} {date}
            </h1>
            <div className="stepper">
              <button
                aria-label="Previous hour"
                disabled={!hour}
                onClick={() => setSlot(hour - 1)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">{label}</span>
              <button
                aria-label="Next hour"
                disabled={hour === now}
                onClick={() => setSlot(hour + 1 === now ? null : hour + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          <div
            ref={timeline}
            className="timeline"
            role="group"
            aria-label="Hourly member averages and latest count"
          >
            {picked.series.map((r, i) => {
              const t = i === now ? "Now" : hourLabel(i);
              return (
                <button
                  key={i}
                  aria-label={
                    t + ", " + (r ? r.count + " members" : "no reading")
                  }
                  aria-pressed={hour === i}
                  onClick={() => setSlot(i === now ? null : i)}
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
