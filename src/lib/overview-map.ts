import { mainCluster, type ReplayPin } from "./replay-map";

export type OverviewPosition = { lat: number; lng: number };
export type OverviewPoint = { x: number; y: number };
export type OverviewPin = { g: ReplayPin; x: number; y: number };
export type OverviewCluster = { x: number; y: number; items: OverviewPin[] };

export const OVERVIEW_PADDING = { left: 44, right: 44, top: 72, bottom: 48 };
export const OVERVIEW_MIN_ZOOM = 4;
export const OVERVIEW_MAX_ZOOM = 18;
export const OVERVIEW_FIT_MAX_ZOOM = 12;
export const OVERVIEW_FOCUS_ZOOM = 13;

export type OverviewView = { cx: number; cy: number; scale: number };

// Same projection as the bundled Natural Earth outlines and local overview.
export function projectOverview(lat: number, lng: number) {
  return { x: (lng - 107) * 14, y: (-lat - 8) * 16 };
}

/** Pan by a screen-pixel delta, keeping the same zoom. */
export function panOverview(view: OverviewView, dx: number, dy: number): OverviewView {
  return {
    cx: view.cx - dx / view.scale,
    cy: view.cy - dy / view.scale,
    scale: view.scale,
  };
}

/** Zoom around a container point so the location under the pointer stays put. */
export function zoomOverviewAt(
  view: OverviewView,
  scale: number,
  x: number,
  y: number,
  width: number,
  height: number,
): OverviewView {
  const nextScale = Math.max(leafletScale(OVERVIEW_MIN_ZOOM), Math.min(leafletScale(OVERVIEW_MAX_ZOOM), scale));
  const worldX = view.cx + (x - width / 2) / view.scale;
  const worldY = view.cy + (y - height / 2) / view.scale;
  return {
    cx: worldX - (x - width / 2) / nextScale,
    cy: worldY - (y - height / 2) / nextScale,
    scale: nextScale,
  };
}

// Screen pixels per projected unit at a given Leaflet zoom, so the overview
// opens and focuses at the same scale as the interactive street map.
export function leafletScale(zoom: number) {
  return (256 * 2 ** zoom) / (360 * 14);
}

export function overviewPinPosition(
  gyms: ReplayPin[],
  view: {
    width: number;
    height: number;
    cx: number;
    cy: number;
    scale: number;
  },
): OverviewPin[] {
  const halfW = view.width / 2 / view.scale + 80 / view.scale;
  const halfH = view.height / 2 / view.scale + 80 / view.scale;
  return gyms.flatMap((g) => {
    if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return [];
    const { x: wx, y: wy } = projectOverview(g.lat, g.lng);
    if (Math.abs(wx - view.cx) > halfW || Math.abs(wy - view.cy) > halfH)
      return [];
    return [
      {
        g,
        x: view.width / 2 + (wx - view.cx) * view.scale,
        y: view.height / 2 + (wy - view.cy) * view.scale,
      },
    ];
  });
}

function bounds(points: OverviewPoint[]) {
  let minX = points[0].x;
  let maxX = minX;
  let minY = points[0].y;
  let maxY = minY;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function projectGyms(gyms: OverviewPosition[]): OverviewPoint[] {
  return gyms.flatMap((g) =>
    Number.isFinite(g.lat) && Number.isFinite(g.lng)
      ? [projectOverview(g.lat, g.lng)]
      : [],
  );
}

/**
 * Fit to the densest group of gyms (the same anchor as the Leaflet view) and
 * snap to a whole zoom level, matching Leaflet's fitBounds margin. Regional
 * outliers do not shrink the city view.
 */
export function fitOverview(
  state: string,
  gyms: ReplayPin[],
  width: number,
  height: number,
) {
  const anchor = mainCluster(state, gyms).points;
  const points = projectGyms(anchor.length ? anchor : gyms);
  const { cx, cy, minX, maxX, minY, maxY } = bounds(
    points.length ? points : [projectOverview(-31.95, 115.86)],
  );
  const spanX = Math.max(0.35, maxX - minX);
  const spanY = Math.max(0.35, maxY - minY);
  const availableWidth = Math.max(
    120,
    width - OVERVIEW_PADDING.left - OVERVIEW_PADDING.right,
  );
  const availableHeight = Math.max(
    120,
    height - OVERVIEW_PADDING.top - OVERVIEW_PADDING.bottom,
  );
  const rawScale = Math.min(
    availableWidth / spanX,
    availableHeight / spanY,
  );
  const zoom = Math.max(
    3,
    Math.min(
      OVERVIEW_FIT_MAX_ZOOM,
      Math.floor(Math.log2(rawScale / leafletScale(0))),
    ),
  );
  return { cx, cy, scale: leafletScale(zoom) };
}

/** Centre on one gym at the same minimum zoom the street map uses. */
export function focusOverview(
  position: OverviewPosition,
  minimumScale: number,
) {
  const { x, y } = projectOverview(position.lat, position.lng);
  return {
    cx: x,
    cy: y,
    scale: Math.max(leafletScale(OVERVIEW_FOCUS_ZOOM), minimumScale),
  };
}

/**
 * Whole-zoom expansion for a cluster: at least one level in, enough to fit
 * the cluster's gyms, and never past the maximum zoom.
 */
export function clusterZoomScale(
  items: OverviewPin[],
  currentScale: number,
  width: number,
  height: number,
) {
  const points = projectGyms(items.map(({ g }) => g));
  if (!points.length) return null;
  const { minX, maxX, minY, maxY, cx, cy } = bounds(points);
  const spanX = Math.max(0.08, maxX - minX);
  const spanY = Math.max(0.08, maxY - minY);
  const rawScale = Math.min(
    Math.max(100, width - 160) / spanX,
    Math.max(100, height - 190) / spanY,
  );
  const currentZoom = Math.floor(Math.log2(currentScale / leafletScale(0)));
  const targetZoom = Math.min(
    OVERVIEW_MAX_ZOOM,
    Math.max(
      currentZoom + 1,
      Math.ceil(Math.log2(rawScale / leafletScale(0))),
    ),
  );
  return { cx, cy, scale: leafletScale(targetZoom) };
}

/**
 * Greedy screen-space clustering so dense city pins stay readable without a
 * clustering library. Each cluster's centre is the average of its members.
 */
export function clusterProjected(
  items: OverviewPin[],
  radius: number,
): OverviewCluster[] {
  const groups: OverviewCluster[] = [];
  const limit = radius * radius;
  for (const item of items) {
    let nearest: OverviewCluster | undefined;
    let nearestDistance = limit;
    for (const group of groups) {
      const dx = group.x - item.x;
      const dy = group.y - item.y;
      const distance = dx * dx + dy * dy;
      if (distance <= nearestDistance) {
        nearest = group;
        nearestDistance = distance;
      }
    }
    if (nearest) {
      const count = nearest.items.length + 1;
      nearest.x += (item.x - nearest.x) / count;
      nearest.y += (item.y - nearest.y) / count;
      nearest.items.push(item);
    } else {
      groups.push({ x: item.x, y: item.y, items: [item] });
    }
  }
  return groups;
}
