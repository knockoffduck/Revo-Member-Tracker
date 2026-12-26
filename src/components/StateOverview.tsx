import {
  createMemo,
  createSignal,
  createEffect,
  on,
  onMount,
  onCleanup,
  untrack,
  For,
} from "solid-js";
import { LocateFixed, Map as MapIcon, Minus, Plus } from "lucide-solid";
import paths from "../lib/australia-paths.json";
import { postcodeData } from "../lib/postcodeData";
import type { ReplayPin } from "../lib/replay-map";
import {
  clusterProjected,
  clusterZoomScale,
  fitOverview,
  focusOverview,
  leafletScale,
  overviewPinPosition,
  projectOverview,
  OVERVIEW_MAX_ZOOM,
  OVERVIEW_MIN_ZOOM,
  type OverviewCluster,
  type OverviewPin,
} from "../lib/overview-map";
import { getCrowdLevelMeta } from "./CrowdLevelBadge";

const CLUSTER_RADIUS = 74;
const MIN_SCALE = leafletScale(OVERVIEW_MIN_ZOOM);
const MAX_SCALE = leafletScale(OVERVIEW_MAX_ZOOM);

export default function StateOverview(props: {
  gyms: ReplayPin[];
  picked: ReplayPin;
  target: { state: string; gym?: string };
  pick: (id: string) => void;
  hour: number | null;
  onShowStreets: () => void;
}) {
  let node!: HTMLDivElement;
  const [size, setSize] = createSignal({ width: 760, height: 606 });
  const [view, setView] = createSignal<{
    cx: number;
    cy: number;
    scale: number;
  } | null>(null);
  const [hasStreets, setHasStreets] = createSignal(false);

  onMount(() => {
    setHasStreets(document.body.hasAttribute("data-streets"));
    const measure = (width: number, height: number) => {
      if (width && height)
        setSize({ width: Math.round(width), height: Math.round(height) });
    };
    const rect = node.getBoundingClientRect();
    measure(rect.width, rect.height);
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      measure(width, height);
    });
    observer.observe(node);
    onCleanup(() => observer.disconnect());
  });

  const fit = createMemo(() => {
    const { width, height } = size();
    return fitOverview(props.target.state, props.gyms, width, height);
  });
  const current = createMemo(() => view() ?? fit());

  // Follow explicit gym targets (quietest button, gym picker, hour jump) and
  // reset to the fitted view whenever the state changes.
  createEffect(
    on(
      () => props.target.state + "\u0000" + (props.target.gym ?? ""),
      () => {
        untrack(() => {
          const gymId = props.target.gym;
          const gym = gymId
            ? props.gyms.find((g) => g.id === gymId)
            : undefined;
          if (gym && Number.isFinite(gym.lat) && Number.isFinite(gym.lng)) {
            setView(focusOverview(gym, fit().scale));
          } else {
            setView(null);
          }
        });
      },
    ),
  );

  const box = createMemo(() => {
    const { width, height } = size();
    const { cx, cy, scale } = current();
    const w = width / scale;
    const h = height / scale;
    return {
      viewBox: `${cx - w / 2} ${cy - h / 2} ${w} ${h}`,
      width,
      height,
      cx,
      cy,
      scale,
    };
  });

  const visible = createMemo<OverviewPin[]>(() =>
    overviewPinPosition(props.gyms, box()),
  );

  const clusters = createMemo(() =>
    clusterProjected(visible(), CLUSTER_RADIUS),
  );

  const suburbLabels = createMemo(() => {
    const { width, height, cx, cy, scale } = box();
    const occupied: { x: number; y: number }[] = [];
    const out: { name: string; x: number; y: number }[] = [];
    for (const { lat, lng, suburb } of Object.values(postcodeData)) {
      if (!suburb || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const { x: wx, y: wy } = projectOverview(lat, lng);
      const x = width / 2 + (wx - cx) * scale;
      const y = height / 2 + (wy - cy) * scale;
      if (x < -60 || y < -30 || x > width + 60 || y > height + 30) continue;
      if (
        occupied.some(
          (other) =>
            Math.abs(other.x - x) < 110 && Math.abs(other.y - y) < 42,
        )
      )
        continue;
      occupied.push({ x, y });
      out.push({ name: suburb, x, y });
      if (out.length >= 40) break;
    }
    return out;
  });

  function zoomCluster(cluster: OverviewCluster) {
    const { width, height } = size();
    const next = clusterZoomScale(
      cluster.items,
      current().scale,
      width,
      height,
    );
    if (next && next.scale > current().scale) setView(next);
  }

  function zoomIn() {
    setView((previous) => {
      const base = previous ?? fit();
      return { ...base, scale: Math.min(MAX_SCALE, base.scale * 2) };
    });
  }

  function zoomOut() {
    setView((previous) => {
      const base = previous ?? fit();
      return { ...base, scale: Math.max(MIN_SCALE, base.scale / 2) };
    });
  }

  return (
    <div
      class="night-map state-overview"
      role="group"
      aria-label="Australian gym locations"
    >
      <div ref={node} class="aus-map overview-map">
        <svg
          class="overview-svg"
          viewBox={box().viewBox}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          {Object.entries(paths).map(([state, d]) => (
            <path
              d={d}
              class={state === props.target.state ? "active" : undefined}
            />
          ))}
        </svg>
        <For each={suburbLabels()}>
          {(label) => (
            <span
              class="overview-suburb"
              aria-hidden="true"
              style={{ left: label.x + "px", top: label.y + "px" }}
            >
              {label.name}
            </span>
          )}
        </For>
        <For each={clusters()}>
          {(cluster) => {
            if (cluster.items.length === 1) {
              const { g, x, y } = cluster.items[0];
              const reading = () =>
                g.series[props.hour ?? g.series.length - 1];
              const selected = () => props.picked.id === g.id;
              const size = () =>
                Math.min(52, 32 + (reading()?.count ?? 0) * 0.25);
              const colour = () => {
                const percentage = reading()?.percentage;
                return percentage == null
                  ? "unknown"
                  : getCrowdLevelMeta(percentage).label.toLowerCase();
              };
              const description = () =>
                g.name +
                " · " +
                (reading() ? reading()!.count + " members" : "No reading");
              return (
                <button
                  type="button"
                  class={`gym-pin ${colour()}${selected() ? " selected" : ""}`}
                  style={{
                    left: x + "px",
                    top: y + "px",
                    width: size() + "px",
                    height: size() + "px",
                  }}
                  title={description()}
                  aria-label={description()}
                  onClick={() => props.pick(g.id)}
                >
                  {reading()?.count ?? "—"}
                </button>
              );
            }
            const count = cluster.items.length;
            const selected = () =>
              cluster.items.some((it) => it.g.id === props.picked.id);
            const description = count + " gyms · Zoom in";
            return (
              <button
                type="button"
                class={`gym-cluster${selected() ? " selected" : ""}`}
                style={{
                  left: cluster.x + "px",
                  top: cluster.y + "px",
                  width: "46px",
                  height: "40px",
                }}
                title={description}
                aria-label={description}
                onClick={() => zoomCluster(cluster)}
              >
                <strong>{count}</strong> gyms
              </button>
            );
          }}
        </For>
      </div>
      <div class="map-tools">
        {hasStreets() && (
          <button
            type="button"
            aria-label="Show street map"
            title="Show street map"
            onClick={() => props.onShowStreets()}
          >
            <MapIcon size={18} />
          </button>
        )}
        <button
          type="button"
          aria-label="Zoom in"
          disabled={current().scale >= MAX_SCALE * 1.001}
          onClick={zoomIn}
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={current().scale <= MIN_SCALE * 1.001}
          onClick={zoomOut}
        >
          <Minus size={18} />
        </button>
        <button
          type="button"
          aria-label="Reset map view"
          onClick={() => setView(null)}
        >
          <LocateFixed size={18} />
        </button>
      </div>
      <small class="map-source">Natural Earth · Approximate suburbs</small>
    </div>
  );
}
