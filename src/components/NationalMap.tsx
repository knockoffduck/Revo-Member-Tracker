import paths from "@/lib/australia-paths.json";

// Natural Earth 1:50m admin-1 boundaries. Coordinates use the same projection
// as the outline, x = (longitude - 107) * 14, y = (-latitude - 8) * 16.
// Separate callouts keep neighbouring cities selectable on phone screens.
const locations: Record<string, [number, number, number, number, string]> = {
  WA: [124, 383, 114, 448, "Perth"],
  SA: [442, 431, 333, 491, "Adelaide"],
  VIC: [531, 477, 660, 514, "Melbourne"],
  NSW: [619, 414, 686, 357, "Sydney"],
  NT: [334, 71, 301, 145, "Darwin"],
  TAS: [565, 558, 422, 568, "Hobart"],
  QLD: [645, 312, 639, 227, "Brisbane"],
  ACT: [590, 437, 694, 438, "Canberra"],
};
export default function NationalMap(props: {
  regions: { state: string; members: unknown[] }[];
  active: string;
  choose: (state: string) => void;
}) {
  const { regions, choose } = props;
  return (
    <div
      class="national-map night-map"
      role="group"
      aria-label="Australian gym locations by state"
    >
      <div class="national-canvas">
        <svg viewBox="0 0 770 600" aria-hidden="true">
          {Object.entries(paths).map(([state, d]) => {
            const available = regions.some((r) => r.state === state);
            return (
              <path
                class={available ? "available" : ""}
                d={d}
                onClick={() => available && choose(state)}
              />
            );
          })}
          {Object.entries(locations).map(
            ([state, [x, y, lx, ly]]) =>
              regions.some((r) => r.state === state) && (
                <g>
                  <path
                    d={`M${x} ${y} L${lx} ${ly}`}
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r="7"
                    fill="currentColor"
                    stroke="var(--paper)"
                    stroke-width="3"
                  />
                </g>
              ),
          )}
        </svg>
        {regions.map((r) => {
          const point = locations[r.state];
          if (!point) return null;
          const [, , x, y, city] = point;
          return (
            <button
              class={props.active === r.state ? "chosen" : ""}
              style={{
                left: (x / 770) * 100 + "%",
                top: (y / 600) * 100 + "%",
              }}
              onClick={() => choose(r.state)}
              aria-label={`Explore ${r.state}, ${r.members.length} gyms`}
            >
              <strong>{r.state}</strong>
              <span>{r.members.length} gyms</span>
              <small>{city}</small>
            </button>
          );
        })}
      </div>
      <small class="map-source">Boundaries · Natural Earth</small>
    </div>
  );
}
