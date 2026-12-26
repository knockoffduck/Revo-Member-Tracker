import L from "leaflet";
import paths from "../lib/australia-paths.json";
import { postcodeData } from "../lib/postcodeData";

// Reverse the projection used for the bundled Natural Earth overview.
// Render in Leaflet's coordinate system so labels stay attached while zooming.
export function localMap(map: L.Map) {
  const land = L.layerGroup().addTo(map);
  for (const outline of Object.values(paths)) {
    for (const shape of outline.matchAll(/M([^Z]+)Z/g)) {
      const points = shape[1]
        .trim()
        .split(/\s+/)
        .map((pair) => {
          const [x, y] = pair.split(",").map(Number);
          return L.latLng(-8 - y / 16, 107 + x / 14);
        });
      if (points.length >= 3)
        L.polygon(points, {
          interactive: false,
          color: "var(--hairline)",
          weight: 1,
          fillColor: "var(--surface)",
          fillOpacity: 1,
        }).addTo(land);
    }
  }
  const labels = L.layerGroup().addTo(map);
  const cities = Object.values(postcodeData);
  function draw() {
    labels.clearLayers();
    const occupied: L.Point[] = [];
    for (const { lat, lng, suburb } of cities) {
      if (!suburb || !map.getBounds().contains([lat, lng])) continue;
      const pt = map.latLngToContainerPoint([lat, lng]);
      if (
        occupied.some(
          (o) => Math.abs(o.x - pt.x) < 110 && Math.abs(o.y - pt.y) < 42,
        )
      )
        continue;
      occupied.push(pt);
      const span = document.createElement("span");
      span.textContent = suburb;
      L.marker([lat, lng], {
        keyboard: false,
        interactive: false,
        pane: "overlayPane",
        icon: L.divIcon({
          className: "local-suburb",
          html: span,
          iconSize: [106, 22],
        }),
      }).addTo(labels);
    }
  }
  draw();
  map.on("moveend", draw);
  const attribution = "Natural Earth · Approximate suburbs";
  map.attributionControl.addAttribution(attribution);
  return () => {
    map.off("moveend", draw);
    map.removeLayer(labels);
    map.removeLayer(land);
    map.attributionControl.removeAttribution(attribution);
  };
}
