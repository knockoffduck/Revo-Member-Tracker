import { expect, test } from "bun:test";
import {
  clusterProjected,
  clusterZoomScale,
  fitOverview,
  focusOverview,
  leafletScale,
  overviewPinPosition,
  panOverview,
  projectOverview,
  zoomOverviewAt,
} from "../src/lib/overview-map";

const pin = (id, lat, lng) => ({
  id,
  name: id,
  lat,
  lng,
  state: "WA",
  closed: false,
  series: [],
  time: "",
  date: "",
  zone: "",
});

test("projection matches the bundled Natural Earth outline", () => {
  const perth = projectOverview(-31.95, 115.86);
  expect(perth.x).toBeCloseTo(124.04, 2);
  expect(perth.y).toBeCloseTo(383.2, 2);
});

test("fit snaps to whole Leaflet zoom levels and keeps the dense cluster in frame", () => {
  const gyms = [
    pin("a", -31.95, 115.86),
    pin("b", -31.85, 115.9),
    pin("c", -32.05, 116.0),
    pin("far", -33.3, 115.74),
  ];
  const fit = fitOverview("WA", gyms, 885, 606);
  const zoom = Math.log2(fit.scale / leafletScale(0));
  expect(Math.abs(zoom - Math.round(zoom))).toBeLessThan(1e-9);
  expect(zoom).toBeLessThanOrEqual(12);
  for (const gym of gyms.slice(0, 3)) {
    const { x, y } = projectOverview(gym.lat, gym.lng);
    const sx = 885 / 2 + (x - fit.cx) * fit.scale;
    const sy = 606 / 2 + (y - fit.cy) * fit.scale;
    expect(sx).toBeGreaterThanOrEqual(44);
    expect(sx).toBeLessThanOrEqual(885 - 44);
    expect(sy).toBeGreaterThanOrEqual(72);
    expect(sy).toBeLessThanOrEqual(606 - 48);
  }
  // Regional outlier does not stretch the fitted metro view to the state.
  const far = projectOverview(-33.3, 115.74);
  const farX = 885 / 2 + (far.x - fit.cx) * fit.scale;
  const farY = 606 / 2 + (far.y - fit.cy) * fit.scale;
  expect(
    farX < 0 || farX > 885 || farY < 0 || farY > 606,
  ).toBe(true);
});

test("focus centres on a gym at street-map zoom", () => {
  const gym = { lat: -32.0015, lng: 115.9205 };
  const focus = focusOverview(gym, leafletScale(9));
  const { x, y } = projectOverview(gym.lat, gym.lng);
  expect(focus.cx).toBeCloseTo(x, 6);
  expect(focus.cy).toBeCloseTo(y, 6);
  expect(focus.scale).toBeCloseTo(leafletScale(13), 6);
});

test("clustering merges nearby pins and keeps distant pins separate", () => {
  const items = [
    { g: pin("a", 0, 0), x: 100, y: 100 },
    { g: pin("b", 0, 0), x: 130, y: 110 },
    { g: pin("c", 0, 0), x: 400, y: 300 },
  ];
  const groups = clusterProjected(items, 74);
  expect(groups.length).toBe(2);
  expect(groups[0].items.length).toBe(2);
  expect(groups[0].x).toBeCloseTo(115, 6);
  expect(groups[0].y).toBeCloseTo(105, 6);
  expect(groups[1].items[0].g.id).toBe("c");
});

test("cluster expansion zooms at least one whole level and fits the group", () => {
  const items = [
    { g: pin("a", -31.95, 115.86), x: 0, y: 0 },
    { g: pin("b", -31.96, 115.87), x: 0, y: 0 },
  ];
  const start = leafletScale(9);
  const next = clusterZoomScale(items, start, 390, 600);
  expect(next).not.toBeNull();
  const startZoom = Math.log2(start / leafletScale(0));
  const nextZoom = Math.log2(next.scale / leafletScale(0));
  expect(nextZoom).toBeGreaterThanOrEqual(startZoom + 1);
  expect(Math.abs(nextZoom - Math.round(nextZoom))).toBeLessThan(1e-9);
  expect(nextZoom).toBeLessThanOrEqual(18);
  expect(clusterZoomScale([], start, 390, 600)).toBeNull();
});

test("panning and anchored zoom preserve the world point under the pointer", () => {
  const view = { cx: 100, cy: 200, scale: leafletScale(10) };
  const panned = panOverview(view, 50, -25);
  expect(panned.cx).toBeCloseTo(100 - 50 / view.scale, 9);
  expect(panned.cy).toBeCloseTo(200 + 25 / view.scale, 9);
  const wide = 800;
  const tall = 600;
  const x = 640;
  const y = 120;
  const next = zoomOverviewAt(view, view.scale * 2, x, y, wide, tall);
  const worldX = view.cx + (x - wide / 2) / view.scale;
  const worldY = view.cy + (y - tall / 2) / view.scale;
  expect(next.cx + (x - wide / 2) / next.scale).toBeCloseTo(worldX, 9);
  expect(next.cy + (y - tall / 2) / next.scale).toBeCloseTo(worldY, 9);
});

test("pin positions project into container pixels and skip offscreen gyms", () => {
  const gyms = [pin("in", -31.95, 115.86), pin("out", -33.3, 115.74)];
  const { x, y } = projectOverview(-31.95, 115.86);
  const view = { width: 885, height: 606, cx: x, cy: y, scale: leafletScale(11) };
  const placed = overviewPinPosition(gyms, view);
  expect(placed.length).toBe(1);
  expect(placed[0].g.id).toBe("in");
  expect(placed[0].x).toBeCloseTo(885 / 2, 6);
  expect(placed[0].y).toBeCloseTo(606 / 2, 6);
});
