import L from "leaflet";
import {
  leafletLayer,
  PolygonSymbolizer,
  LineSymbolizer,
  CenteredTextSymbolizer,
  LineLabelSymbolizer,
  LineLabelPlacement,
  type Filter,
  type PaintRule,
  type LabelRule,
} from "protomaps-leaflet";

// Geofabrik Shortbread 1.0. The same inverted tile pane as the original map
// applies the night palette, so draw light cartography into the canvas.
const kinds =
  (...names: string[]): Filter =>
  (_, feature) =>
    names.includes(String(feature.props.kind));
const colors = {
  paper: "hsl(42 25% 94%)",
  urban: "hsl(30 5% 87%)",
  industry: "hsl(304 14% 84%)",
  parks: "hsl(107 47% 79%)",
  forest: "hsl(103 33% 71%)",
  fields: "hsl(69 43% 84%)",
  sand: "hsl(48 77% 85%)",
  water: "hsl(197 55% 71%)",
  campus: "hsl(49 60% 88%)",
  building: "hsl(17 16% 76%)",
  edge: "hsl(17 12% 63%)",
  road: "white",
  arterial: "hsl(49 94% 77%)",
  primary: "hsl(31 95% 73%)",
  freeway: "hsl(350 74% 70%)",
  outline: "hsl(20 9% 59%)",
  track: "hsl(20 10% 50%)",
  ink: "hsl(215 12% 18%)",
};

function area(dataLayer: string, fill: string, filter?: Filter): PaintRule {
  return { dataLayer, filter, symbolizer: new PolygonSymbolizer({ fill }) };
}
function line(
  dataLayer: string,
  color: string,
  width: number | ((z: number) => number),
  filter?: Filter,
): PaintRule {
  return {
    dataLayer,
    filter,
    symbolizer: new LineSymbolizer({
      color,
      width,
      lineCap: "round",
      lineJoin: "round",
    }),
  };
}
const highways = kinds("motorway", "trunk");
const primary = kinds("primary");
const major = kinds("secondary", "tertiary");
const minor = kinds(
  "residential",
  "living_street",
  "unclassified",
  "pedestrian",
  "road",
);
const paintRules: PaintRule[] = [
  area("land", colors.urban, kinds("residential", "commercial", "retail")),
  area("land", colors.industry, kinds("industrial", "railway", "quarry")),
  area(
    "land",
    colors.fields,
    kinds("farmland", "farmyard", "orchard", "vineyard", "meadow", "heath"),
  ),
  area(
    "land",
    colors.parks,
    kinds(
      "park",
      "garden",
      "grass",
      "grassland",
      "village_green",
      "recreation_ground",
      "pitch",
      "golf_course",
      "cemetery",
      "playground",
    ),
  ),
  area("land", colors.forest, kinds("forest", "wood", "scrub", "wetland")),
  area("land", colors.sand, kinds("sand", "beach")),
  area(
    "sites",
    colors.campus,
    kinds("school", "university", "college", "hospital"),
  ),
  area("sites", colors.parks, kinds("sports_centre", "stadium", "golf_course")),
  area("ocean", colors.water),
  area("water_polygons", colors.water),
  line("water_lines", colors.water, (z) => (z >= 14 ? 2 : 1)),
  line("boundaries", "hsl(270 18% 61%)", 1),
  area("pier_polygons", colors.urban),
  area("street_polygons", colors.road),
  {
    dataLayer: "buildings",
    minzoom: 14,
    symbolizer: new PolygonSymbolizer({
      fill: colors.building,
      stroke: colors.edge,
      width: 0.5,
    }),
  },
  line(
    "streets",
    colors.track,
    (z) => (z > 15 ? 1.3 : 0.65),
    kinds("track", "footway", "cycleway", "path", "steps", "bridleway"),
  ),
  line(
    "streets",
    colors.track,
    (z) => (z > 13 ? 1.8 : 0.8),
    (_, f) => !!f.props.rail,
  ),
  line("streets", colors.road, (z) => (z > 15 ? 3 : 1.1), kinds("service")),
];
// Draw casings first within each class to keep connected intersections open.
for (const [filter, fill, weight] of [
  [minor, colors.road, 1],
  [major, colors.arterial, 1.6],
  [primary, colors.primary, 2],
  [highways, colors.freeway, 2.45],
] as const) {
  const width = (z: number) =>
    Math.max(0.65, Math.min(14, weight * 2 ** ((z - 11) / 2.4)));
  paintRules.push(
    line(
      "streets",
      colors.outline,
      (z) => width(z) + (z >= 13 ? 1.5 : 0.8),
      filter,
    ),
    line("streets", fill, width, filter),
  );
}
const label = {
  fontFamily: "DM, sans-serif",
  labelProps: ["name_en", "name"],
  fill: colors.ink,
  stroke: "white",
  width: 2.3,
};
const labelRules: LabelRule[] = [
  {
    dataLayer: "place_labels",
    filter: kinds("city", "state_capital", "capital"),
    symbolizer: new CenteredTextSymbolizer({
      ...label,
      fontSize: 17,
      fontWeight: 700,
    }),
  },
  {
    dataLayer: "place_labels",
    minzoom: 8,
    filter: kinds("town", "village"),
    symbolizer: new CenteredTextSymbolizer({
      ...label,
      fontSize: 14,
      fontWeight: 600,
    }),
  },
  {
    dataLayer: "place_labels",
    minzoom: 10,
    filter: kinds("suburb", "neighbourhood", "quarter", "hamlet", "locality"),
    symbolizer: new CenteredTextSymbolizer({
      ...label,
      fontSize: 12,
      fontWeight: 600,
    }),
  },
  {
    dataLayer: "water_polygons_labels",
    minzoom: 10,
    symbolizer: new CenteredTextSymbolizer({
      ...label,
      fontSize: 12,
      fontStyle: "italic",
      fill: "hsl(210 55% 32%)",
    }),
  },
  {
    dataLayer: "street_labels",
    minzoom: 11,
    symbolizer: new LineLabelSymbolizer({
      ...label,
      fontSize: (z) => (z >= 15 ? 12 : 10.5),
      position: LineLabelPlacement.Center,
      repeatDistance: 300,
    }),
  },
  {
    dataLayer: "pois",
    minzoom: 15,
    symbolizer: new CenteredTextSymbolizer({
      ...label,
      fontSize: 11,
      maxLineChars: 20,
    }),
  },
  {
    dataLayer: "addresses",
    minzoom: 17,
    symbolizer: new CenteredTextSymbolizer({
      ...label,
      fontSize: 10,
      labelProps: ["housenumber"],
    }),
  },
];
export function streetLayer() {
  // protomaps-leaflet extends the globally registered Leaflet GridLayer.
  window.L = L;
  return leafletLayer({
    url: "/map/{z}/{x}/{y}.pbf",
    maxDataZoom: 14,
    noWrap: true,
    backgroundColor: colors.paper,
    paintRules,
    labelRules,
    attribution:
      '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="https://download.geofabrik.de/australia-oceania/australia.html">Geofabrik</a>',
  }) as unknown as L.GridLayer;
}
