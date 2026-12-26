import { createSignal, createEffect, onMount, onCleanup, untrack, on } from "solid-js";
import { LocateFixed, Map as MapIcon, Plus, Minus } from "lucide-solid";
import L from "leaflet";
import { localMap } from "./local-map";
import Supercluster from "supercluster";
import { mainCluster, type ReplayPin } from "../lib/replay-map";
import { getCrowdLevelMeta } from "./CrowdLevelBadge";
import "leaflet/dist/leaflet.css";
export default function AustraliaMap(props: {
  gyms: ReplayPin[];
  picked: ReplayPin;
  target: { state: string; gym?: string };
  pick: (id: string) => void;
  hour: number | null;
  autoStreets?: boolean;
}) {
  let node!: HTMLDivElement, map!: L.Map;
  const [zoom, setZoom] = createSignal(4);
  const [status, setStatus] = createSignal<"loading" | "error" | "ready">(
    "ready",
  );
  const [hasStreets, setHasStreets] = createSignal(false);
  const [streetsLoaded, setStreetsLoaded] = createSignal(false);
  const [streetsLoading, setStreetsLoading] = createSignal(false);
  let showStreets = () => {};
  function fit() {
    const points = mainCluster(props.target.state, props.gyms).points;
    if (points.length)
      map.fitBounds(L.latLngBounds(points.map((g) => [g.lat, g.lng])), {
        paddingTopLeft: [40, 80],
        paddingBottomRight: [55, 45],
        maxZoom: 12,
        animate: false,
      });
  }
  onMount(() => {
    let active = true;
    let overview: (() => void) | undefined;
    let loadingStreets = false;
    map = L.map(node, {
      zoomControl: false,
      minZoom: 3,
      maxZoom: 18,
      scrollWheelZoom: "center",
      maxBounds: [
        [-57, 87],
        [6, 179],
      ],
    }).setView([-27, 134], 4);
    function addLayer(layer: L.GridLayer, onReady?: (ok: boolean) => void) {
      if (!active) return;
      let failed = false;
      layer
        .on("loading", () => {
          failed = false;
          setStatus("loading");
        })
        .on("tileerror", () => {
          failed = true;
        })
        .on("load", () => {
          if (failed) map.removeLayer(layer);
          setStatus(failed ? "error" : "ready");
          onReady?.(!failed);
        })
        .addTo(map);
    }
    const streetTiles = document.body.hasAttribute("data-streets");
    setHasStreets(streetTiles);
    if (streetTiles) {
      overview = localMap(map);
      showStreets = () => {
        if (!active || loadingStreets || streetsLoaded()) return;
        loadingStreets = true;
        setStreetsLoading(true);
        setStatus("loading");
        const done = (ok: boolean) => {
          if (!active) return;
          loadingStreets = false;
          setStreetsLoading(false);
          if (ok) {
            overview?.();
            overview = undefined;
            setStreetsLoaded(true);
          }
        };
        void import("./street-map")
          .then(({ streetLayer }) => {
            if (!active) return;
            addLayer(streetLayer(), done);
          })
          .catch(() => {
            if (active) setStatus("error");
            done(false);
          });
      };
    } else if (document.body.hasAttribute("data-tiles")) {
      addLayer(
        L.tileLayer("/tiles/{z}/{x}/{y}.png", {
          noWrap: true,
          attribution:
            '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
        }),
      );
    } else overview = localMap(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(node);
    map.on("zoomend", () => setZoom(map.getZoom()));
    const markers = L.layerGroup().addTo(map);
    createEffect(
      on(
        () => `${props.target.state}|${props.target.gym ?? ""}`,
        () => {
          const g = untrack(() => props.gyms).find(
            (gym) => gym.id === props.target.gym,
          );
          if (g)
            map.setView([g.lat, g.lng], Math.max(13, map.getZoom()), {
              animate: false,
            });
          else untrack(fit);
        },
      ),
    );
    createEffect(() => {
      const index = new Supercluster<{ gym: ReplayPin }>({
        radius: 74,
        extent: 256,
        maxZoom: 16,
      }).load(
        props.gyms.map((gym) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [gym.lng, gym.lat] },
          properties: { gym },
        })),
      );
      createEffect(() => {
        markers.clearLayers();
        for (const feature of index.getClusters([110, -46, 156, -9], zoom())) {
          const [lng, lat] = feature.geometry.coordinates;
          const item = feature.properties;
          if ("cluster" in item) {
            const members = index.getLeaves(item.cluster_id, item.point_count);
            const description = item.point_count + " gyms · Zoom in";
            const marker = L.marker([lat, lng], {
              title: description,
              icon: L.divIcon(),
            })
              .on("click", () =>
                map.setView(
                  [lat, lng],
                  index.getClusterExpansionZoom(item.cluster_id),
                ),
              )
              .bindTooltip(description);
            createEffect(() =>
              marker.setIcon(
                L.divIcon({
                  className:
                    "gym-cluster" +
                    (members.some(
                      (m) => m.properties.gym.id === props.picked.id,
                    )
                      ? " selected"
                      : ""),
                  iconSize: [46, 40],
                  html: "<strong>" + item.point_count + "</strong> gyms",
                }),
              ),
            );
            marker.addTo(markers);
            marker.getElement()?.setAttribute("aria-label", description);
          } else {
            const g = item.gym;
            const marker = L.marker([lat, lng], { icon: L.divIcon() }).on(
              "click",
              () => props.pick(g.id),
            );
            const tip = document.createElement("span");
            marker.bindTooltip(tip);
            createEffect(() => {
              const r = g.series[props.hour ?? g.series.length - 1];
              const selected = props.picked.id === g.id;
              const size = Math.min(52, 32 + (r?.count ?? 0) * 0.25);
              const colour =
                r?.percentage == null
                  ? "unknown"
                  : getCrowdLevelMeta(r.percentage).label.toLowerCase();
              tip.textContent =
                g.name + " · " + (r ? r.count + " members" : "No reading");
              marker.setZIndexOffset(selected ? 1000 : 0).setIcon(
                L.divIcon({
                  className:
                    "gym-pin " + colour + (selected ? " selected" : ""),
                  iconSize: [size, size],
                  html: String(r?.count ?? "—"),
                }),
              );
              marker.options.title = tip.textContent;
              marker.getElement()?.setAttribute("aria-label", tip.textContent);
              marker.getElement()?.setAttribute("title", tip.textContent);
            });
            marker.addTo(markers);
            marker
              .getElement()
              ?.setAttribute("aria-label", tip.textContent || g.name);
          }
        }
      });
    });
    if (props.autoStreets && streetTiles) showStreets();
    onCleanup(() => {
      active = false;
      overview?.();
      observer.disconnect();
      map.remove();
    });
  });
  return (
    <div class="night-map" role="group" aria-label="Australian gym locations">
      <div ref={node} class="aus-map absolute inset-0 size-full" />
      {status() !== "ready" && (
        <div class="tile-status" role="status">
          {status() === "loading"
            ? "Loading streets…"
            : "Some streets could not load. Gym pins are still available."}
        </div>
      )}
      <div class="map-tools">
        {hasStreets() && (
          <button
            type="button"
            aria-label={streetsLoaded() ? "Street map shown" : "Show street map"}
            title={streetsLoaded() ? "Street map shown" : "Show street map"}
            disabled={streetsLoading() || streetsLoaded()}
            onClick={() => showStreets()}
          >
            <MapIcon size={18} />
          </button>
        )}
        <button
          aria-label="Zoom in"
          disabled={zoom() >= 18}
          onClick={() => map.zoomIn()}
        >
          <Plus size={18} />
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom() <= 3}
          onClick={() => map.zoomOut()}
        >
          <Minus size={18} />
        </button>
        <button aria-label="Reset map view" onClick={fit}>
          <LocateFixed size={18} />
        </button>
      </div>
    </div>
  );
}
