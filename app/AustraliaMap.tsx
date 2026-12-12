"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { divIcon, latLngBounds, DomEvent } from "leaflet";
import Supercluster from "supercluster";
import { LocateFixed, Minus, Plus } from "lucide-react";
import { getCrowdLevelMeta } from "./components/CrowdLevelBadge";
import { mainCluster, type ReplayPin } from "@/lib/replay-map";

type MapProps = {
  gyms: ReplayPin[];
  picked: ReplayPin;
  hour: number | null;
  target: { state: string; gym?: string };
  pick: (id: string) => void;
};

function MapContent({ gyms, picked, hour, target, pick }: MapProps) {
  const map = useMap();
  const controls = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (controls.current) DomEvent.disableClickPropagation(controls.current);
  }, []);
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const points = useMemo(
    () =>
      new Supercluster<{ gym: ReplayPin }>({
        radius: 74,
        extent: 256,
        maxZoom: 16,
      }).load(
        gyms.map((gym) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [gym.lng, gym.lat] },
          properties: { gym },
        })),
      ),
    [gyms],
  );
  const fit = useMemo(
    () => () => {
      const region = gyms.filter((g) => g.state === target.state);
      const bounds = latLngBounds(
        mainCluster(target.state, region).points.map((g) => [g.lat, g.lng]),
      );
      if (bounds.isValid())
        map.fitBounds(bounds, {
          paddingTopLeft: [40, 80],
          paddingBottomRight: [55, 45],
          maxZoom: 12,
          animate: false,
        });
    },
    [map, gyms, target.state],
  );
  useEffect(() => {
    const gym = gyms.find((g) => g.id === target.gym);
    if (gym)
      map.setView([gym.lat, gym.lng], Math.max(13, map.getZoom()), {
        animate: false,
      });
    else fit();
  }, [map, fit, gyms, target]);
  useEffect(() => {
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(map.getContainer());
    return () => resize.disconnect();
  }, [map]);
  return (
    <>
      {points.getClusters([110, -46, 156, -9], zoom).map((feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        const props = feature.properties;
        if ("cluster" in props) {
          const count = props.point_count;
          const members = points.getLeaves(props.cluster_id, count);
          const selected = members.some(
            (m) => m.properties.gym.id === picked.id,
          );
          const label = count + " gyms · Zoom in";
          return (
            <Marker
              key={"group-" + props.cluster_id}
              position={[lat, lng]}
              title={label}
              icon={divIcon({
                className: selected ? "gym-cluster selected" : "gym-cluster",
                iconSize: [46, 40],
                html: `<strong>${count}</strong> gyms`,
              })}
              eventHandlers={{
                click: () =>
                  map.setView(
                    [lat, lng],
                    points.getClusterExpansionZoom(props.cluster_id),
                  ),
              }}
            >
              <Tooltip>{label}</Tooltip>
            </Marker>
          );
        }
        const g = props.gym;
        const reading = g.series[hour ?? g.series.length - 1];
        const colour =
          reading?.percentage == null
            ? "unknown"
            : getCrowdLevelMeta(reading.percentage).label.toLowerCase();
        const title =
          g.name +
          " · " +
          (reading ? reading.count + " members" : "No reading");
        const size = Math.min(52, 32 + (reading?.count ?? 0) * 0.25);
        return (
          <Marker
            key={g.id}
            position={[lat, lng]}
            title={title}
            zIndexOffset={picked.id === g.id ? 1000 : 0}
            icon={divIcon({
              className:
                "gym-pin " + colour + (picked.id === g.id ? " selected" : ""),
              iconSize: [size, size],
              html: String(reading?.count ?? "—"),
            })}
            eventHandlers={{ click: () => pick(g.id) }}
          >
            <Tooltip>{title}</Tooltip>
          </Marker>
        );
      })}
      <div className="map-tools" ref={controls}>
        <button
          aria-label="Zoom in"
          disabled={zoom >= map.getMaxZoom()}
          onClick={() => map.zoomIn()}
        >
          <Plus size={18} />
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= map.getMinZoom()}
          onClick={() => map.zoomOut()}
        >
          <Minus size={18} />
        </button>
        <button aria-label="Reset map view" onClick={fit}>
          <LocateFixed size={18} />
        </button>
      </div>
    </>
  );
}

function StreetTiles() {
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const failed = useRef(false);
  return (
    <>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        noWrap
        attribution='<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'
        eventHandlers={{
          loading: () => {
            failed.current = false;
            setStatus("loading");
          },
          tileerror: () => {
            failed.current = true;
          },
          load: () => setStatus(failed.current ? "error" : "ready"),
        }}
      />
      {status !== "ready" && (
        <div role="status" className="tile-status">
          {status === "loading"
            ? "Loading streets…"
            : "Some streets could not load. Gym pins are still available."}
        </div>
      )}
    </>
  );
}

export default function AustraliaMap(props: MapProps) {
  return (
    <div
      className="night-map"
      role="group"
      aria-label="Australian gym locations"
    >
      <MapContainer
        center={[-27, 134]}
        zoom={4}
        minZoom={3}
        maxZoom={18}
        zoomControl={false}
        maxBounds={[
          [-57, 87],
          [6, 179],
        ]}
        scrollWheelZoom="center"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
        }}
        className="aus-map"
      >
        <StreetTiles />
        <MapContent {...props} />
      </MapContainer>
    </div>
  );
}
